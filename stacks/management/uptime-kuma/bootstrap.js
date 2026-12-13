/*
 * bootstrap.js — Provisionamento do Uptime Kuma (Etapa 28).
 *
 * Executado DENTRO do container uptime-kuma (onde há socket.io-client em
 * /app/node_modules). Usa a API socket.io oficial do próprio Kuma — nenhuma
 * alteração no banco é feita diretamente.
 *
 * Uso (no host):
 *   docker cp bootstrap.js uptime-kuma:/tmp/bootstrap.js
 *   docker cp /root/.kuma-admin-pass uptime-kuma:/tmp/admin_pass
 *   docker exec -e NODE_PATH=/app/node_modules uptime-kuma node /tmp/bootstrap.js
 *   docker exec uptime-kuma rm -f /tmp/bootstrap.js /tmp/admin_pass /tmp/kuma-2fa-uri
 *
 * Reprovisionar do zero (apaga e recria os monitores): acrescente -e KUMA_RESET=1.
 *
 * Observação de rede: os monitores falam com os serviços diretamente pelos
 * nomes de container na rede `proxy` (ex.: http://homepage:3000). Não se usa o
 * IP do host (192.168.18.254) porque o firewall do host bloqueia, por política,
 * o tráfego da ponte Docker (172.18.0.0/16) para as portas publicadas, e o
 * Traefik usa `sniStrict` (não aceita SNI divergente). O caminho externo
 * (TLS/roteamento) é validado pelo health-check local (Etapa 18) e pelo widget
 * do Homepage. O Traefik em si é checado por TCP na porta 443.
 *
 * Não imprimir segredos. Idempotente: não recria usuários/monitores existentes.
 */
"use strict";

const fs = require("fs");
const io = require("socket.io-client");

const URL = "http://127.0.0.1:3001";
const ADMIN_USER = "admin";
const SLUG = "homelab";
const STATUS_TITLE = "Home Lab";

function readSecret(path) {
    return fs.readFileSync(path, "utf8").trim();
}

const adminPass = readSecret("/tmp/admin_pass");

const socket = io(URL, {
    transports: ["websocket"],
    reconnection: false,
    timeout: 15000,
});

const emit = (event, ...args) =>
    new Promise((resolve) => {
        socket.emit(event, ...args, (res) => resolve(res));
    });

let currentMonitors = {};

function baseMonitor(type, name, extra) {
    return Object.assign(
        {
            type,
            name,
            parent: null,
            url: "",
            wsSubprotocol: "",
            method: "GET",
            protocol: null,
            location: "world",
            ipFamily: null,
            interval: 120,
            retryInterval: 60,
            resendInterval: 0,
            maxretries: 1,
            retryOnlyOnStatusCodeFailure: false,
            notificationIDList: {},
            ignoreTls: false,
            upsideDown: false,
            expiryNotification: false,
            domainExpiryNotification: false,
            maxredirects: 0,
            accepted_statuscodes: ["200-299"],
            saveResponse: false,
            saveErrorResponse: true,
            responseMaxLength: 1024,
            dns_resolve_type: "A",
            dns_resolve_server: "",
            docker_container: "",
            docker_host: null,
            proxyId: null,
            basic_auth_user: "",
            basic_auth_pass: "",
            headers: "",
            bearer_token: "",
            mqttUsername: "",
            mqttPassword: "",
            mqttTopic: "",
            mqttWebsocketPath: "",
            mqttSuccessMessage: "",
            mqttCheckType: "keyword",
            authMethod: null,
            oauth_auth_method: "client_secret_basic",
            httpBodyEncoding: "json",
            kafkaProducerBrokers: [],
            kafkaProducerSaslOptions: { mechanism: "None" },
            cacheBust: false,
            kafkaProducerSsl: false,
            kafkaProducerAllowAutoTopicCreation: false,
            gamedigGivenPortOnly: true,
            gamedigToken: "",
            remote_browser: null,
            screenshot_delay: 0,
            rabbitmqNodes: [],
            rabbitmqUsername: "",
            rabbitmqPassword: "",
            conditions: [],
            system_service_name: "",
            sshAuthMethod: "password",
            ntpStratumThreshold: 5,
            ntpTimeOffsetThreshold: 1000,
            ntpRootDispersionThreshold: 500,
            active: true,
            weight: 2000,
        },
        extra
    );
}

const MONITORS = [
    baseMonitor("dns", "AdGuard Home DNS", {
        hostname: "home.home.arpa",
        port: 53,
        dns_resolve_type: "A",
        dns_resolve_server: "adguardhome",
        interval: 120,
        description: "Resolucao DNS local (AdGuard Home)",
    }),
    baseMonitor("port", "Traefik", {
        hostname: "traefik",
        port: 443,
        interval: 120,
        description: "Borda HTTP/HTTPS (TCP 443)",
    }),
    baseMonitor("http", "Homepage", {
        url: "http://homepage:3000/",
        headers: JSON.stringify({ Host: "home.home.arpa" }),
        accepted_statuscodes: ["200-299"],
        interval: 120,
        description: "Painel central (rede proxy)",
    }),
    baseMonitor("http", "Home Assistant", {
        url: "http://homeassistant:8123/",
        accepted_statuscodes: ["200-399"],
        interval: 180,
        description: "Automacao local",
    }),
    baseMonitor("http", "ESPHome", {
        url: "http://esphome:6052/",
        accepted_statuscodes: ["200-299"],
        interval: 180,
        description: "Dashboard ESPHome",
    }),
    baseMonitor("http", "LightNVR", {
        url: "http://lightnvr:8080/",
        accepted_statuscodes: ["200-299"],
        interval: 180,
        description: "CFTV - disponibilidade HTTP (nao valida gravacao)",
    }),
];

const TAG_DEFS = [
    { name: "infraestrutura", color: "#3B82F6", monitors: ["AdGuard Home DNS", "Traefik", "Homepage"] },
    { name: "automacao", color: "#22C55E", monitors: ["Home Assistant", "ESPHome"] },
    { name: "nvr", color: "#F59E0B", monitors: ["LightNVR"] },
];

const STATUS_GROUPS = [
    { name: "Infraestrutura", monitors: ["AdGuard Home DNS", "Traefik", "Homepage"] },
    { name: "Automacao", monitors: ["Home Assistant", "ESPHome"] },
    { name: "Cameras / NVR", monitors: ["LightNVR"] },
];

function log(...a) {
    console.log("[bootstrap]", ...a);
}

async function main() {
    socket.on("monitorList", (list) => {
        if (list && typeof list === "object") {
            currentMonitors = list;
        }
    });
    socket.on("updateMonitorIntoList", (list) => {
        if (list && typeof list === "object") {
            currentMonitors = list;
        }
    });

    // 1. Setup do usuário admin
    const needSetup = await emit("needSetup");
    log("needSetup =", needSetup);
    if (needSetup) {
        const r = await emit("setup", ADMIN_USER, adminPass);
        log("setup ->", JSON.stringify(r));
        if (!r || !r.ok) {
            throw new Error("Falha no setup: " + (r && r.msg));
        }
    } else {
        log("usuário já existe; setup ignorado");
    }

    // 2. Login
    const login = await emit("login", { username: ADMIN_USER, password: adminPass });
    if (!login || !login.ok) {
        throw new Error("Falha no login: " + JSON.stringify(login));
    }
    log("login OK");

    // pequena espera para receber a monitorList inicial
    await new Promise((r) => setTimeout(r, 800));

    // 2b. Reset controlado (KUMA_RESET=1): apaga todos os monitores para
    //     reprovisionar com a definição atual. Não afeta usuário/status page.
    if (process.env.KUMA_RESET === "1") {
        await emit("getMonitorList");
        await new Promise((r) => setTimeout(r, 500));
        for (const id of Object.keys(currentMonitors)) {
            const r = await emit("deleteMonitor", Number(id), false);
            log("monitor removido:", id, JSON.stringify(r && { ok: r.ok }));
        }
        currentMonitors = {};
        await new Promise((r) => setTimeout(r, 500));
    }

    // 3. Criar monitores inexistentes (idempotente por nome)
    const byName = () => {
        const m = {};
        for (const id of Object.keys(currentMonitors)) {
            m[currentMonitors[id].name] = currentMonitors[id].id || Number(id);
        }
        return m;
    };

    for (const mon of MONITORS) {
        let existing = byName();
        if (existing[mon.name]) {
            log("monitor já existe:", mon.name, "id", existing[mon.name]);
            continue;
        }
        const r = await emit("add", mon);
        if (!r || !r.ok) {
            log("ERRO ao criar monitor", mon.name, JSON.stringify(r));
        } else {
            log("monitor criado:", mon.name, "id", r.monitorID);
        }
        await new Promise((r) => setTimeout(r, 300));
    }

    // 3b. Atualiza a lista de monitores (garante nome->id para os passos seguintes)
    await emit("getMonitorList");
    await new Promise((r) => setTimeout(r, 1200));
    log("monitores conhecidos:", Object.values(currentMonitors).map((m) => m.name).join(" | "));

    // 4. Tags (idempotente)
    const tagsRes = await emit("getTags");
    const existingTags = {};
    if (tagsRes && tagsRes.ok) {
        for (const t of tagsRes.tags) {
            existingTags[t.name] = t.id;
        }
    }
    const nameToId = byName();
    for (const def of TAG_DEFS) {
        let tagID = existingTags[def.name];
        if (!tagID) {
            const r = await emit("addTag", { name: def.name, color: def.color });
            if (r && r.ok) {
                tagID = r.tag.id;
                log("tag criada:", def.name, "id", tagID);
            } else {
                log("ERRO tag:", def.name, JSON.stringify(r));
                continue;
            }
        }
        for (const mname of def.monitors) {
            const mid = nameToId[mname];
            if (mid) {
                const rr = await emit("addMonitorTag", tagID, mid, "");
                if (rr && !rr.ok && !/UNIQUE|constraint/i.test(rr.msg || "")) {
                    log("aviso tag:", mname, JSON.stringify(rr));
                }
            }
        }
    }

    // 5. Configurações gerais (trustProxy + timezone)
    const settings = await emit("getSettings");
    if (settings && settings.ok) {
        const data = settings.data;
        log("settings keys:", Object.keys(data).join(","));
        data.trustProxy = true;
        data.serverTimezone = "America/Fortaleza";
        data.disableAuth = false;
        const r = await emit("setSettings", data, adminPass);
        log("setSettings ->", JSON.stringify(r));
    } else {
        log("ERRO getSettings", JSON.stringify(settings));
    }

    // 6. Status page + grupos (idempotente: se existir, recria grupos)
    let sp = await emit("getStatusPage", SLUG);
    if (!sp || !sp.ok) {
        const add = await emit("addStatusPage", STATUS_TITLE, SLUG);
        log("addStatusPage ->", JSON.stringify(add));
        sp = await emit("getStatusPage", SLUG);
    }
    if (!sp || !sp.ok) {
        throw new Error("Falha ao criar status page: " + JSON.stringify(sp));
    }
    const config = sp.config;
    config.title = STATUS_TITLE;
    config.description = "Disponibilidade dos servicos do Home Lab";
    config.theme = "dark";
    config.autoRefreshInterval = 300;
    config.showTags = true;
    config.showPoweredBy = false;
    config.footerText = "";
    config.customCSS = config.customCSS || "body {\n}\n";
    config.rssTitle = STATUS_TITLE;
    config.domainNameList = config.domainNameList || [];
    config.logo = config.logo || "";
    config.analyticsId = null;
    config.analyticsScriptUrl = null;
    config.analyticsType = null;
    config.showOnlyLastHeartbeat = false;
    config.showCertificateExpiry = false;

    const publicGroupList = STATUS_GROUPS.map((g) => ({
        name: g.name,
        monitorList: g.monitors.map((n) => ({ id: nameToId[n] })).filter((x) => x.id),
    }));

    const saved = await emit("saveStatusPage", SLUG, config, config.logo, publicGroupList);
    log("saveStatusPage ->", JSON.stringify(saved && { ok: saved.ok, msg: saved.msg }));

    // 7. 2FA: gera segredo e habilita (a URI é gravada em /tmp para entrega segura)
    const status2fa = await emit("twoFAStatus");
    log("twoFAStatus ->", JSON.stringify(status2fa));
    if (!status2fa || !status2fa.status) {
        const prep = await emit("prepare2FA", adminPass);
        if (prep && prep.ok) {
            fs.writeFileSync("/tmp/kuma-2fa-uri", prep.uri + "\n", { mode: 0o600 });
            const save = await emit("save2FA", adminPass);
            log("save2FA ->", JSON.stringify(save));
        } else {
            log("ERRO prepare2FA", JSON.stringify(prep));
        }
    } else {
        log("2FA já habilitado");
    }

    // Resumo final (sem segredos)
    log("monitores finais:", Object.values(currentMonitors).map((m) => m.name).sort().join(" | "));
    socket.close();
    process.exit(0);
}

socket.on("connect_error", (e) => {
    console.error("[bootstrap] connect_error:", e.message);
    process.exit(1);
});

socket.on("connect", () => {
    log("conectado em", URL);
    main().catch((e) => {
        console.error("[bootstrap] FALHA:", e.message);
        process.exit(1);
    });
});
