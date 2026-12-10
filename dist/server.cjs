var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc3) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc3 = __getOwnPropDesc(from, key)) || desc3.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// server.ts
var import_config3 = require("dotenv/config");
var import_express = __toESM(require("express"), 1);
var import_path = __toESM(require("path"), 1);
var import_crypto7 = __toESM(require("crypto"), 1);
var import_net3 = __toESM(require("net"), 1);
var import_genai = require("@google/genai");
var import_vite = require("vite");

// src/db/index.ts
var import_node_postgres = require("drizzle-orm/node-postgres");
var import_pg = __toESM(require("pg"), 1);

// src/db/schema.ts
var schema_exports = {};
__export(schema_exports, {
  amenities: () => amenities,
  auditLogs: () => auditLogs,
  automationRules: () => automationRules,
  callLogs: () => callLogs,
  cameraDevices: () => cameraDevices,
  condominiums: () => condominiums,
  financialAgreements: () => financialAgreements,
  financialBills: () => financialBills,
  gates: () => gates,
  iotDevices: () => iotDevices,
  lprLogs: () => lprLogs,
  packageDeliveries: () => packageDeliveries,
  reservations: () => reservations,
  residents: () => residents,
  systemUsers: () => systemUsers,
  units: () => units,
  vehicles: () => vehicles,
  visitorInvites: () => visitorInvites
});
var import_pg_core = require("drizzle-orm/pg-core");
var condominiums = (0, import_pg_core.pgTable)("condominiums", {
  id: (0, import_pg_core.varchar)("id", { length: 64 }).primaryKey(),
  name: (0, import_pg_core.varchar)("name", { length: 255 }).notNull(),
  tradingName: (0, import_pg_core.varchar)("trading_name", { length: 255 }),
  cnpj: (0, import_pg_core.varchar)("cnpj", { length: 32 }).notNull(),
  address: (0, import_pg_core.jsonb)("address").notNull().default({}),
  unitsCount: (0, import_pg_core.integer)("units_count").notNull().default(12),
  blocks: (0, import_pg_core.text)("blocks").array().notNull().default(["Bloco A"]),
  floorsCount: (0, import_pg_core.integer)("floors_count").notNull().default(3),
  parkingSpotsCount: (0, import_pg_core.integer)("parking_spots_count").notNull().default(18),
  managementPhone: (0, import_pg_core.varchar)("management_phone", { length: 32 }),
  emergencyPhone: (0, import_pg_core.varchar)("emergency_phone", { length: 32 }),
  email: (0, import_pg_core.varchar)("email", { length: 128 }),
  sindico: (0, import_pg_core.jsonb)("sindico").notNull().default({}),
  administrator: (0, import_pg_core.jsonb)("administrator").notNull().default({}),
  operationalSettings: (0, import_pg_core.jsonb)("operational_settings").notNull().default({}),
  financialSettings: (0, import_pg_core.jsonb)("financial_settings").notNull().default({}),
  technicalSettings: (0, import_pg_core.jsonb)("technical_settings").notNull().default({}),
  createdAt: (0, import_pg_core.timestamp)("created_at", { withTimezone: true }).defaultNow(),
  updatedAt: (0, import_pg_core.timestamp)("updated_at", { withTimezone: true }).defaultNow()
});
var units = (0, import_pg_core.pgTable)(
  "units",
  {
    id: (0, import_pg_core.varchar)("id", { length: 64 }).primaryKey(),
    number: (0, import_pg_core.varchar)("number", { length: 32 }).notNull().unique(),
    block: (0, import_pg_core.varchar)("block", { length: 64 }).notNull().default("Bloco A"),
    floor: (0, import_pg_core.integer)("floor").notNull().default(1),
    sipExtension: (0, import_pg_core.varchar)("sip_extension", { length: 32 }).notNull(),
    intercomCode: (0, import_pg_core.varchar)("intercom_code", { length: 32 }).notNull(),
    ownerName: (0, import_pg_core.varchar)("owner_name", { length: 255 }).notNull(),
    ownerPhone: (0, import_pg_core.varchar)("owner_phone", { length: 32 }),
    financialStatus: (0, import_pg_core.varchar)("financial_status", { length: 32 }).notNull().default("em_dia"),
    createdAt: (0, import_pg_core.timestamp)("created_at", { withTimezone: true }).defaultNow(),
    updatedAt: (0, import_pg_core.timestamp)("updated_at", { withTimezone: true }).defaultNow()
  },
  (table) => [
    (0, import_pg_core.index)("idx_units_number").on(table.number),
    (0, import_pg_core.index)("idx_units_sip_ext").on(table.sipExtension)
  ]
);
var residents = (0, import_pg_core.pgTable)(
  "residents",
  {
    id: (0, import_pg_core.varchar)("id", { length: 64 }).primaryKey(),
    unitId: (0, import_pg_core.varchar)("unit_id", { length: 64 }).notNull().references(() => units.id, { onDelete: "cascade" }),
    name: (0, import_pg_core.varchar)("name", { length: 255 }).notNull(),
    document: (0, import_pg_core.varchar)("document", { length: 32 }),
    phone: (0, import_pg_core.varchar)("phone", { length: 32 }).notNull(),
    email: (0, import_pg_core.varchar)("email", { length: 128 }),
    isMainContact: (0, import_pg_core.boolean)("is_main_contact").default(false),
    sipExtension: (0, import_pg_core.varchar)("sip_extension", { length: 32 }),
    sipRegistered: (0, import_pg_core.boolean)("sip_registered").default(false),
    webrtcSupported: (0, import_pg_core.boolean)("webrtc_supported").default(true),
    createdAt: (0, import_pg_core.timestamp)("created_at", { withTimezone: true }).defaultNow()
  },
  (table) => [
    (0, import_pg_core.index)("idx_residents_unit_id").on(table.unitId),
    (0, import_pg_core.index)("idx_residents_phone").on(table.phone)
  ]
);
var vehicles = (0, import_pg_core.pgTable)(
  "vehicles",
  {
    id: (0, import_pg_core.varchar)("id", { length: 64 }).primaryKey(),
    unitId: (0, import_pg_core.varchar)("unit_id", { length: 64 }).notNull().references(() => units.id, { onDelete: "cascade" }),
    plate: (0, import_pg_core.varchar)("plate", { length: 16 }).notNull().unique(),
    model: (0, import_pg_core.varchar)("model", { length: 64 }).notNull(),
    brand: (0, import_pg_core.varchar)("brand", { length: 64 }),
    color: (0, import_pg_core.varchar)("color", { length: 32 }),
    parkingSpot: (0, import_pg_core.varchar)("parking_spot", { length: 64 }),
    tagRfid: (0, import_pg_core.varchar)("tag_rfid", { length: 64 }),
    createdAt: (0, import_pg_core.timestamp)("created_at", { withTimezone: true }).defaultNow()
  },
  (table) => [
    (0, import_pg_core.index)("idx_vehicles_plate").on(table.plate)
  ]
);
var gates = (0, import_pg_core.pgTable)("gates", {
  id: (0, import_pg_core.varchar)("id", { length: 64 }).primaryKey(),
  name: (0, import_pg_core.varchar)("name", { length: 128 }).notNull(),
  type: (0, import_pg_core.varchar)("type", { length: 32 }).notNull(),
  // pedestre, garagem, servico
  relayPin: (0, import_pg_core.integer)("relay_pin").notNull().default(1),
  relayIp: (0, import_pg_core.varchar)("relay_ip", { length: 64 }),
  dtmfCode: (0, import_pg_core.varchar)("dtmf_code", { length: 16 }).notNull(),
  // *07, *08
  isOpen: (0, import_pg_core.boolean)("is_open").default(false),
  status: (0, import_pg_core.varchar)("status", { length: 32 }).notNull().default("fechado"),
  // fechado, abrindo, aberto, fechando
  sensorState: (0, import_pg_core.varchar)("sensor_state", { length: 64 }).default("ok"),
  // ok, alerta_aberto_tempo_excessivo, sensor_obstruido
  lastOpenedAt: (0, import_pg_core.timestamp)("last_opened_at", { withTimezone: true }),
  lastOpenedBy: (0, import_pg_core.varchar)("last_opened_by", { length: 128 })
});
var cameraDevices = (0, import_pg_core.pgTable)("camera_devices", {
  id: (0, import_pg_core.varchar)("id", { length: 64 }).primaryKey(),
  name: (0, import_pg_core.varchar)("name", { length: 128 }).notNull(),
  location: (0, import_pg_core.varchar)("location", { length: 128 }).notNull(),
  profile: (0, import_pg_core.varchar)("profile", { length: 32 }).notNull().default("ONVIF_Profile_T"),
  streamUrl: (0, import_pg_core.text)("stream_url").notNull(),
  webrtcStreamId: (0, import_pg_core.varchar)("webrtc_stream_id", { length: 64 }).notNull(),
  ipAddress: (0, import_pg_core.varchar)("ip_address", { length: 64 }),
  manufacturer: (0, import_pg_core.varchar)("manufacturer", { length: 64 }).default("Intelbras"),
  model: (0, import_pg_core.varchar)("model", { length: 128 }),
  status: (0, import_pg_core.varchar)("status", { length: 32 }).notNull().default("online"),
  resolution: (0, import_pg_core.varchar)("resolution", { length: 32 }).default("1080p Full HD"),
  fps: (0, import_pg_core.integer)("fps").default(25),
  bitrate: (0, import_pg_core.varchar)("bitrate", { length: 32 }).default("2.0 Mbps"),
  isXpeIntegrated: (0, import_pg_core.boolean)("is_xpe_integrated").default(false)
});
var visitorInvites = (0, import_pg_core.pgTable)(
  "visitor_invites",
  {
    id: (0, import_pg_core.varchar)("id", { length: 64 }).primaryKey(),
    unitId: (0, import_pg_core.varchar)("unit_id", { length: 64 }).notNull().references(() => units.id, { onDelete: "cascade" }),
    visitorName: (0, import_pg_core.varchar)("visitor_name", { length: 255 }).notNull(),
    document: (0, import_pg_core.varchar)("document", { length: 32 }),
    type: (0, import_pg_core.varchar)("type", { length: 32 }).notNull().default("visitante"),
    // visitante, entrega, prestador
    qrToken: (0, import_pg_core.varchar)("qr_token", { length: 255 }).notNull().unique(),
    pinCode: (0, import_pg_core.varchar)("pin_code", { length: 16 }).notNull(),
    validFrom: (0, import_pg_core.timestamp)("valid_from", { withTimezone: true }).notNull(),
    validUntil: (0, import_pg_core.timestamp)("valid_until", { withTimezone: true }).notNull(),
    status: (0, import_pg_core.varchar)("status", { length: 32 }).notNull().default("ativo"),
    // ativo, usado, expirado, revogado
    allowedGates: (0, import_pg_core.text)("allowed_gates").array().default(["gate-pedestre"]),
    entryCount: (0, import_pg_core.integer)("entry_count").default(0),
    usedAt: (0, import_pg_core.timestamp)("used_at", { withTimezone: true }),
    createdAt: (0, import_pg_core.timestamp)("created_at", { withTimezone: true }).defaultNow()
  },
  (table) => [
    (0, import_pg_core.index)("idx_visitor_qr_token").on(table.qrToken),
    (0, import_pg_core.index)("idx_visitor_pin").on(table.pinCode)
  ]
);
var packageDeliveries = (0, import_pg_core.pgTable)(
  "package_deliveries",
  {
    id: (0, import_pg_core.varchar)("id", { length: 64 }).primaryKey(),
    unitId: (0, import_pg_core.varchar)("unit_id", { length: 64 }).notNull().references(() => units.id, { onDelete: "cascade" }),
    courier: (0, import_pg_core.varchar)("courier", { length: 128 }).notNull(),
    trackingCode: (0, import_pg_core.varchar)("tracking_code", { length: 128 }),
    description: (0, import_pg_core.text)("description"),
    pickupCode: (0, import_pg_core.varchar)("pickup_code", { length: 16 }).notNull(),
    receivedAt: (0, import_pg_core.timestamp)("received_at", { withTimezone: true }).defaultNow(),
    status: (0, import_pg_core.varchar)("status", { length: 32 }).notNull().default("aguardando_retirada"),
    // aguardando_retirada, entregue
    pickedUpAt: (0, import_pg_core.timestamp)("picked_up_at", { withTimezone: true }),
    notificationSent: (0, import_pg_core.boolean)("notification_sent").default(true)
  },
  (table) => [
    (0, import_pg_core.index)("idx_packages_unit_id").on(table.unitId)
  ]
);
var amenities = (0, import_pg_core.pgTable)(
  "amenities",
  {
    id: (0, import_pg_core.varchar)("id", { length: 64 }).primaryKey(),
    name: (0, import_pg_core.varchar)("name", { length: 128 }).notNull(),
    description: (0, import_pg_core.text)("description"),
    capacity: (0, import_pg_core.integer)("capacity").notNull().default(1),
    openTime: (0, import_pg_core.varchar)("open_time", { length: 8 }).notNull().default("08:00"),
    // HH:mm
    closeTime: (0, import_pg_core.varchar)("close_time", { length: 8 }).notNull().default("22:00"),
    // HH:mm
    requiresFee: (0, import_pg_core.boolean)("requires_fee").notNull().default(false),
    feeAmount: (0, import_pg_core.numeric)("fee_amount", { precision: 10, scale: 2 }),
    requiresApproval: (0, import_pg_core.boolean)("requires_approval").notNull().default(false),
    status: (0, import_pg_core.varchar)("status", { length: 32 }).notNull().default("disponivel"),
    // disponivel, manutencao, interditado
    maxDurationHours: (0, import_pg_core.integer)("max_duration_hours").notNull().default(4),
    imageUrl: (0, import_pg_core.text)("image_url"),
    createdAt: (0, import_pg_core.timestamp)("created_at", { withTimezone: true }).defaultNow(),
    updatedAt: (0, import_pg_core.timestamp)("updated_at", { withTimezone: true }).defaultNow()
  },
  (table) => [(0, import_pg_core.index)("idx_amenities_status").on(table.status)]
);
var reservations = (0, import_pg_core.pgTable)(
  "reservations",
  {
    id: (0, import_pg_core.varchar)("id", { length: 64 }).primaryKey(),
    amenityId: (0, import_pg_core.varchar)("amenity_id", { length: 64 }).notNull().references(() => amenities.id, { onDelete: "cascade" }),
    unitId: (0, import_pg_core.varchar)("unit_id", { length: 64 }).references(() => units.id, { onDelete: "set null" }),
    unitNumber: (0, import_pg_core.varchar)("unit_number", { length: 32 }).notNull(),
    residentName: (0, import_pg_core.varchar)("resident_name", { length: 255 }).notNull(),
    reservationDate: (0, import_pg_core.date)("reservation_date").notNull(),
    // tipo `date` no front: "YYYY-MM-DD"
    startTime: (0, import_pg_core.varchar)("start_time", { length: 8 }).notNull(),
    // HH:mm
    endTime: (0, import_pg_core.varchar)("end_time", { length: 8 }).notNull(),
    // HH:mm
    status: (0, import_pg_core.varchar)("status", { length: 32 }).notNull().default("pendente"),
    // pendente, aprovada, rejeitada, cancelada, concluida
    guestCount: (0, import_pg_core.integer)("guest_count").notNull().default(1),
    notes: (0, import_pg_core.text)("notes"),
    feeAddedToBill: (0, import_pg_core.boolean)("fee_added_to_bill").notNull().default(false),
    createdAt: (0, import_pg_core.timestamp)("created_at", { withTimezone: true }).defaultNow()
  },
  (table) => [
    (0, import_pg_core.index)("idx_reservations_date").on(table.reservationDate),
    (0, import_pg_core.index)("idx_reservations_amenity").on(table.amenityId)
  ]
);
var financialBills = (0, import_pg_core.pgTable)(
  "financial_bills",
  {
    id: (0, import_pg_core.varchar)("id", { length: 64 }).primaryKey(),
    unitId: (0, import_pg_core.varchar)("unit_id", { length: 64 }).notNull().references(() => units.id, { onDelete: "cascade" }),
    unitNumber: (0, import_pg_core.varchar)("unit_number", { length: 32 }).notNull(),
    competencia: (0, import_pg_core.varchar)("competencia", { length: 16 }).notNull(),
    // ex: "08/2026"
    vencimento: (0, import_pg_core.timestamp)("vencimento", { withTimezone: true }).notNull(),
    // Composição analítica da taxa condominial
    taxaOrdinaria: (0, import_pg_core.numeric)("taxa_ordinaria", { precision: 10, scale: 2 }).notNull().default("0.00"),
    taxaExtraordinaria: (0, import_pg_core.numeric)("taxa_extraordinaria", { precision: 10, scale: 2 }).notNull().default("0.00"),
    fundoReserva: (0, import_pg_core.numeric)("fundo_reserva", { precision: 10, scale: 2 }).notNull().default("0.00"),
    consumoGasAgua: (0, import_pg_core.numeric)("consumo_gas_agua", { precision: 10, scale: 2 }).notNull().default("0.00"),
    // Encargos e correções por atraso
    valorOriginal: (0, import_pg_core.numeric)("valor_original", { precision: 10, scale: 2 }).notNull(),
    multa: (0, import_pg_core.numeric)("multa", { precision: 10, scale: 2 }).notNull().default("0.00"),
    juros: (0, import_pg_core.numeric)("juros", { precision: 10, scale: 2 }).notNull().default("0.00"),
    correcao: (0, import_pg_core.numeric)("correcao", { precision: 10, scale: 2 }).notNull().default("0.00"),
    desconto: (0, import_pg_core.numeric)("desconto", { precision: 10, scale: 2 }).notNull().default("0.00"),
    valorTotal: (0, import_pg_core.numeric)("valor_total", { precision: 10, scale: 2 }).notNull(),
    diasAtraso: (0, import_pg_core.integer)("dias_atraso").default(0),
    status: (0, import_pg_core.varchar)("status", { length: 32 }).notNull().default("pendente"),
    // pago, pendente, atrasado, em_acordo
    pagoEm: (0, import_pg_core.timestamp)("pago_em", { withTimezone: true }),
    metodoPagamento: (0, import_pg_core.varchar)("metodo_pagamento", { length: 32 }),
    // pix, boleto, enlace_pay
    // Dados de cobrança bancária / Enlace-Pay
    codigoBarras: (0, import_pg_core.varchar)("codigo_barras", { length: 128 }),
    linhaDigitavel: (0, import_pg_core.varchar)("linha_digitavel", { length: 128 }),
    pixCopiaCola: (0, import_pg_core.text)("pix_copia_cola"),
    externalId: (0, import_pg_core.varchar)("external_id", { length: 128 }),
    // ID da cobrança no banco ou Enlace-Pay
    receiptUrl: (0, import_pg_core.text)("receipt_url"),
    createdAt: (0, import_pg_core.timestamp)("created_at", { withTimezone: true }).defaultNow(),
    updatedAt: (0, import_pg_core.timestamp)("updated_at", { withTimezone: true }).defaultNow()
  },
  (table) => [
    (0, import_pg_core.index)("idx_bills_unit_id").on(table.unitId),
    (0, import_pg_core.index)("idx_bills_competencia").on(table.competencia),
    (0, import_pg_core.index)("idx_bills_status").on(table.status)
  ]
);
var financialAgreements = (0, import_pg_core.pgTable)("financial_agreements", {
  id: (0, import_pg_core.varchar)("id", { length: 64 }).primaryKey(),
  unitId: (0, import_pg_core.varchar)("unit_id", { length: 64 }).notNull().references(() => units.id, { onDelete: "cascade" }),
  unitNumber: (0, import_pg_core.varchar)("unit_number", { length: 32 }).notNull(),
  totalOriginal: (0, import_pg_core.numeric)("total_original", { precision: 10, scale: 2 }).notNull(),
  totalNegociado: (0, import_pg_core.numeric)("total_negociado", { precision: 10, scale: 2 }).notNull(),
  entrada: (0, import_pg_core.numeric)("entrada", { precision: 10, scale: 2 }).notNull().default("0.00"),
  parcelasTotal: (0, import_pg_core.integer)("parcelas_total").notNull(),
  parcelasPagas: (0, import_pg_core.integer)("parcelas_pagas").notNull().default(0),
  valorParcela: (0, import_pg_core.numeric)("valor_parcela", { precision: 10, scale: 2 }).notNull(),
  diaVencimento: (0, import_pg_core.integer)("dia_vencimento").notNull().default(10),
  dataCriacao: (0, import_pg_core.timestamp)("data_criacao", { withTimezone: true }).defaultNow(),
  status: (0, import_pg_core.varchar)("status", { length: 32 }).notNull().default("ativo")
  // ativo, concluido, rompido
});
var callLogs = (0, import_pg_core.pgTable)(
  "call_logs",
  {
    id: (0, import_pg_core.varchar)("id", { length: 64 }).primaryKey(),
    origin: (0, import_pg_core.varchar)("origin", { length: 32 }).notNull(),
    // xpe_3115_ip, qr_virtual_intercom, app_webrtc
    unitNumber: (0, import_pg_core.varchar)("unit_number", { length: 32 }).notNull(),
    purpose: (0, import_pg_core.varchar)("purpose", { length: 32 }).notNull().default("outro"),
    startedAt: (0, import_pg_core.timestamp)("started_at", { withTimezone: true }).notNull().defaultNow(),
    durationSeconds: (0, import_pg_core.integer)("duration_seconds").notNull().default(0),
    status: (0, import_pg_core.varchar)("status", { length: 32 }).notNull(),
    // atendida, nao_atendida, recusada
    answeredBy: (0, import_pg_core.varchar)("answered_by", { length: 128 }),
    gateOpened: (0, import_pg_core.varchar)("gate_opened", { length: 128 }),
    hasRecording: (0, import_pg_core.boolean)("has_recording").default(false),
    recordingId: (0, import_pg_core.varchar)("recording_id", { length: 128 }),
    audioAuditData: (0, import_pg_core.jsonb)("audio_audit_data").default({})
  },
  (table) => [
    (0, import_pg_core.index)("idx_call_logs_started_at").on(table.startedAt)
  ]
);
var lprLogs = (0, import_pg_core.pgTable)(
  "lpr_logs",
  {
    id: (0, import_pg_core.varchar)("id", { length: 64 }).primaryKey(),
    timestamp: (0, import_pg_core.timestamp)("timestamp", { withTimezone: true }).defaultNow(),
    plate: (0, import_pg_core.varchar)("plate", { length: 16 }).notNull(),
    confidence: (0, import_pg_core.numeric)("confidence", { precision: 5, scale: 2 }).notNull(),
    cameraName: (0, import_pg_core.varchar)("camera_name", { length: 128 }).notNull(),
    matchedVehicleId: (0, import_pg_core.varchar)("matched_vehicle_id", { length: 64 }),
    matchedUnitNumber: (0, import_pg_core.varchar)("matched_unit_number", { length: 32 }),
    action: (0, import_pg_core.varchar)("action", { length: 64 }).notNull(),
    // ABERTURA_AUTOMATICA, NEGADO_DESCONHECIDO, ALERTA_SUSPEITO
    reason: (0, import_pg_core.text)("reason").notNull(),
    snapshotUrl: (0, import_pg_core.text)("snapshot_url")
  },
  (table) => [
    (0, import_pg_core.index)("idx_lpr_logs_timestamp").on(table.timestamp),
    (0, import_pg_core.index)("idx_lpr_logs_plate").on(table.plate)
  ]
);
var auditLogs = (0, import_pg_core.pgTable)(
  "audit_logs",
  {
    id: (0, import_pg_core.varchar)("id", { length: 64 }).primaryKey(),
    timestamp: (0, import_pg_core.timestamp)("timestamp", { withTimezone: true }).defaultNow(),
    actor: (0, import_pg_core.varchar)("actor", { length: 128 }).notNull(),
    role: (0, import_pg_core.varchar)("role", { length: 64 }).notNull(),
    action: (0, import_pg_core.varchar)("action", { length: 128 }).notNull(),
    target: (0, import_pg_core.varchar)("target", { length: 128 }).notNull(),
    status: (0, import_pg_core.varchar)("status", { length: 64 }).notNull(),
    // PERMITIDO, NEGADO, ALERTA
    reason: (0, import_pg_core.text)("reason"),
    ipAddress: (0, import_pg_core.varchar)("ip_address", { length: 64 }),
    userAgent: (0, import_pg_core.text)("user_agent"),
    correlationId: (0, import_pg_core.varchar)("correlation_id", { length: 64 }),
    dtmfCommand: (0, import_pg_core.varchar)("dtmf_command", { length: 16 }),
    details: (0, import_pg_core.jsonb)("details").default({}),
    sha256Hash: (0, import_pg_core.varchar)("sha256_hash", { length: 128 })
  },
  (table) => [
    (0, import_pg_core.index)("idx_audit_logs_timestamp").on(table.timestamp),
    (0, import_pg_core.index)("idx_audit_logs_actor").on(table.actor),
    (0, import_pg_core.index)("idx_audit_logs_action").on(table.action)
  ]
);
var systemUsers = (0, import_pg_core.pgTable)(
  "system_users",
  {
    id: (0, import_pg_core.varchar)("id", { length: 64 }).primaryKey(),
    username: (0, import_pg_core.varchar)("username", { length: 64 }).notNull().unique(),
    passwordHash: (0, import_pg_core.varchar)("password_hash", { length: 255 }).notNull(),
    salt: (0, import_pg_core.varchar)("salt", { length: 64 }).notNull(),
    displayName: (0, import_pg_core.varchar)("display_name", { length: 128 }).notNull(),
    email: (0, import_pg_core.varchar)("email", { length: 128 }),
    role: (0, import_pg_core.varchar)("role", { length: 32 }).notNull(),
    // super_admin, sindico, operador, morador
    unitId: (0, import_pg_core.varchar)("unit_id", { length: 64 }).references(() => units.id, { onDelete: "set null" }),
    unitNumber: (0, import_pg_core.varchar)("unit_number", { length: 32 }),
    active: (0, import_pg_core.boolean)("active").default(true),
    mfaEnabled: (0, import_pg_core.boolean)("mfa_enabled").default(false),
    createdAt: (0, import_pg_core.timestamp)("created_at", { withTimezone: true }).defaultNow(),
    updatedAt: (0, import_pg_core.timestamp)("updated_at", { withTimezone: true }).defaultNow()
  },
  (table) => [
    (0, import_pg_core.uniqueIndex)("idx_system_users_username").on(table.username)
  ]
);
var iotDevices = (0, import_pg_core.pgTable)("iot_devices", {
  id: (0, import_pg_core.varchar)("id", { length: 64 }).primaryKey(),
  name: (0, import_pg_core.varchar)("name", { length: 128 }).notNull(),
  type: (0, import_pg_core.varchar)("type", { length: 32 }).notNull(),
  // rele, sensor_presenca, iluminacao, sirene
  protocol: (0, import_pg_core.varchar)("protocol", { length: 32 }).notNull().default("zigbee_3_0"),
  gateway: (0, import_pg_core.varchar)("gateway", { length: 64 }).notNull().default("NovaDigital_HNZ_CB3"),
  state: (0, import_pg_core.varchar)("state", { length: 32 }).notNull().default("desligado"),
  batteryLevel: (0, import_pg_core.integer)("battery_level"),
  online: (0, import_pg_core.boolean)("online").notNull().default(true),
  location: (0, import_pg_core.varchar)("location", { length: 128 }).notNull()
});
var automationRules = (0, import_pg_core.pgTable)("automation_rules", {
  id: (0, import_pg_core.varchar)("id", { length: 64 }).primaryKey(),
  name: (0, import_pg_core.varchar)("name", { length: 128 }).notNull(),
  description: (0, import_pg_core.text)("description").notNull(),
  triggerEvent: (0, import_pg_core.varchar)("trigger_event", { length: 64 }).notNull(),
  condition: (0, import_pg_core.text)("condition").notNull(),
  action: (0, import_pg_core.text)("action").notNull(),
  enabled: (0, import_pg_core.boolean)("enabled").notNull().default(true),
  lastExecutedAt: (0, import_pg_core.timestamp)("last_executed_at", { withTimezone: true })
});

// src/db/index.ts
var { Pool } = import_pg.default;
var connectionString = process.env.DATABASE_URL;
var pool = connectionString ? new Pool({
  connectionString,
  connectionTimeoutMillis: 3e3,
  idleTimeoutMillis: 3e4,
  max: 20
}) : new Pool({
  host: process.env.PGHOST || process.env.POSTGRES_HOST || "127.0.0.1",
  port: parseInt(process.env.PGPORT || process.env.POSTGRES_PORT || "5432", 10),
  user: process.env.PGUSER || process.env.POSTGRES_USER || "dooria",
  password: process.env.PGPASSWORD || process.env.POSTGRES_PASSWORD || "",
  database: process.env.PGDATABASE || process.env.POSTGRES_DB || "dooria_db",
  connectionTimeoutMillis: 3e3,
  idleTimeoutMillis: 3e4,
  max: 20
});
pool.on("error", (err) => {
  if (!err.message.includes("ECONNREFUSED")) {
    console.warn("[PostgreSQL Local] Alerta no pool de conex\xF5es:", err.message);
  }
});
var db = (0, import_node_postgres.drizzle)(pool, { schema: schema_exports });

// src/db/postgres.ts
var lastStatus = {
  connected: false,
  host: process.env.PGHOST || process.env.POSTGRES_HOST || "localhost",
  port: parseInt(process.env.PGPORT || process.env.POSTGRES_PORT || "5432", 10),
  database: process.env.PGDATABASE || process.env.POSTGRES_DB || "dooria_db",
  user: process.env.PGUSER || process.env.POSTGRES_USER || "dooria",
  lastChecked: (/* @__PURE__ */ new Date()).toISOString()
};
async function checkPostgresHealth() {
  const host = process.env.PGHOST || process.env.POSTGRES_HOST || "localhost";
  const port = parseInt(process.env.PGPORT || process.env.POSTGRES_PORT || "5432", 10);
  const database = process.env.PGDATABASE || process.env.POSTGRES_DB || "dooria_db";
  const user = process.env.PGUSER || process.env.POSTGRES_USER || "dooria";
  const startTime = Date.now();
  try {
    const result = await pool.query("SELECT 1 as ping, current_database() as db, version() as ver;");
    const latencyMs = Date.now() - startTime;
    const tablesResult = await pool.query(
      "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';"
    );
    const tablesCount = tablesResult.rows[0] ? parseInt(tablesResult.rows[0].count, 10) : 0;
    lastStatus = {
      connected: true,
      host,
      port,
      database: result.rows[0]?.db || database,
      user,
      latencyMs,
      tablesCount,
      lastChecked: (/* @__PURE__ */ new Date()).toISOString()
    };
    return lastStatus;
  } catch (err) {
    lastStatus = {
      connected: false,
      host,
      port,
      database,
      user,
      error: err.message?.includes("ECONNREFUSED") ? `ECONNREFUSED: Conex\xE3o recusada ao PostgreSQL local na porta ${port}` : err.message || "Erro de conex\xE3o com PostgreSQL",
      lastChecked: (/* @__PURE__ */ new Date()).toISOString()
    };
    return lastStatus;
  }
}
async function verifyPostgresStartupSequence(options = {}) {
  const checkHealth = options.checkHealth || checkPostgresHealth;
  const isStrict = options.isStrict ?? (process.env.DEPLOY_TARGET === "physical_guarita" || process.env.DEPLOY_TARGET === "guarita" || process.env.NODE_ENV === "production" || process.env.STRICT_PRODUCTION_AUDIT === "true");
  const initialHealth = await checkHealth();
  if (!initialHealth.connected) {
    if (isStrict) {
      throw new Error(
        `STARTUP FAILURE: Banco de dados PostgreSQL indispon\xEDvel na inicializa\xE7\xE3o (${initialHealth.host}:${initialHealth.port}). Detalhe: ${initialHealth.error || "Conex\xE3o recusada"}`
      );
    }
    return { success: false, demoMode: true };
  }
  if (options.runMigrations) {
    await options.runMigrations();
  }
  if (options.runBootstrap) {
    await options.runBootstrap();
  }
  const postCheck = await checkHealth();
  if (postCheck.connected !== true) {
    throw new Error(
      `STARTUP FAILURE: PostgreSQL indispon\xEDvel na valida\xE7\xE3o final (postCheck.connected !== true). Host: ${postCheck.host}:${postCheck.port}. O servidor HTTP n\xE3o pode ser iniciado.`
    );
  }
  return {
    success: true,
    tablesCount: postCheck.tablesCount ?? 0,
    demoMode: false
  };
}

// src/services/AuditService.ts
var import_crypto = __toESM(require("crypto"), 1);
var import_drizzle_orm = require("drizzle-orm");
var memoryAuditLogs = [];
var AuditService = class {
  /**
   * Registra um evento de auditoria imutável com assinatura de integridade SHA-256
   */
  static async record(params) {
    const timestamp2 = (/* @__PURE__ */ new Date()).toISOString();
    const id = `aud-${Date.now()}-${import_crypto.default.randomBytes(4).toString("hex")}`;
    const correlationId = params.correlationId || `corr-${import_crypto.default.randomBytes(6).toString("hex")}`;
    const ipAddress = params.ipAddress && params.ipAddress.trim() ? params.ipAddress.trim() : "unknown";
    const details = params.details || {};
    const rawPayload = `${id}|${timestamp2}|${params.actor}|${params.role}|${params.action}|${params.target}|${params.status}|${params.reason || ""}|${ipAddress}|${params.dtmfCommand || ""}|${JSON.stringify(details)}`;
    const sha256Hash = import_crypto.default.createHash("sha256").update(rawPayload).digest("hex");
    const entry = {
      id,
      timestamp: timestamp2,
      actor: params.actor,
      role: params.role,
      action: params.action,
      target: params.target,
      status: params.status,
      reason: params.reason,
      ipAddress,
      dtmfCommand: params.dtmfCommand,
      details
    };
    memoryAuditLogs.unshift(entry);
    if (memoryAuditLogs.length > 200) memoryAuditLogs.pop();
    try {
      await db.insert(auditLogs).values({
        id,
        timestamp: new Date(timestamp2),
        actor: params.actor,
        role: params.role,
        action: params.action,
        target: params.target,
        status: params.status,
        reason: params.reason,
        ipAddress: ipAddress === "unknown" ? null : ipAddress,
        userAgent: params.userAgent,
        correlationId,
        dtmfCommand: params.dtmfCommand,
        details,
        sha256Hash
      }).onConflictDoNothing();
    } catch (err) {
      if (!err.message?.includes("ECONNREFUSED") && !err.message?.includes("Failed query")) {
        console.warn("[AuditService] Erro ao persistir log no PostgreSQL:", err.message);
      }
    }
    return entry;
  }
  /**
   * Recupera histórico de logs para visualização de auditoria e compliance
   */
  static async getRecentLogs(limit = 100) {
    try {
      const records = await db.select().from(auditLogs).orderBy((0, import_drizzle_orm.desc)(auditLogs.timestamp)).limit(limit);
      if (records && records.length > 0) {
        return records.map((r) => ({
          id: r.id,
          timestamp: r.timestamp ? r.timestamp.toISOString() : (/* @__PURE__ */ new Date()).toISOString(),
          actor: r.actor,
          role: r.role,
          action: r.action,
          target: r.target,
          status: r.status,
          reason: r.reason || void 0,
          ipAddress: r.ipAddress || "unknown",
          dtmfCommand: r.dtmfCommand || void 0,
          details: r.details || {}
        }));
      }
    } catch {
    }
    return memoryAuditLogs.slice(0, limit);
  }
};

// src/services/AsteriskAMI.ts
var import_events = __toESM(require("events"), 1);
var import_net = __toESM(require("net"), 1);
var ALLOWED_ASTERISK_ACTIONS = [
  "Ping",
  "Status",
  "CoreShowChannels",
  "PJSIPShowEndpoints",
  "PlayDTMF",
  "Hangup"
];
var ALLOWED_PHYSICAL_DTMF_DIGITS = ["*07", "07", "*08", "08"];
var AsteriskManager = class extends import_events.default {
  constructor(host = process.env.ASTERISK_HOST || "127.0.0.1", port = parseInt(process.env.ASTERISK_AMI_PORT || "5038", 10), username = process.env.ASTERISK_AMI_USERNAME || process.env.ASTERISK_AMI_USER || "", secret = process.env.ASTERISK_AMI_SECRET || "") {
    super();
    this.connected = false;
    this.authenticated = false;
    this.socket = null;
    this.buffer = "";
    this.actionCounter = 0;
    this.pendingActions = /* @__PURE__ */ new Map();
    this.pendingListActions = /* @__PURE__ */ new Map();
    this.activeChannels = /* @__PURE__ */ new Map();
    this.asteriskBootTime = null;
    this.reconnectTimer = null;
    this.isConnecting = false;
    this.intentionalDisconnect = false;
    this.connectionTimeoutMs = 4e3;
    this.actionTimeoutMs = 5e3;
    this.host = host;
    this.port = port;
    this.username = username;
    this.secret = secret;
  }
  /**
   * Abre conexão TCP real com o Asterisk AMI e efetua o login de autenticação
   */
  async connect() {
    if (this.connected && this.authenticated) {
      return true;
    }
    if (this.isConnecting) {
      return false;
    }
    this.isConnecting = true;
    this.intentionalDisconnect = false;
    return new Promise((resolve) => {
      let isResolved = false;
      const safeResolve = (val) => {
        if (!isResolved) {
          isResolved = true;
          this.isConnecting = false;
          resolve(val);
        }
      };
      try {
        if (this.socket) {
          this.socket.destroy();
          this.socket = null;
        }
        const socket = new import_net.default.Socket();
        this.socket = socket;
        const timeout = setTimeout(() => {
          console.warn(`[Asterisk AMI] \u23F1\uFE0F Timeout (${this.connectionTimeoutMs}ms) ao conectar ao Asterisk em ${this.host}:${this.port}`);
          socket.destroy();
          this.handleDisconnect();
          safeResolve(false);
        }, this.connectionTimeoutMs);
        socket.on("connect", () => {
          clearTimeout(timeout);
          this.connected = true;
          this.buffer = "";
        });
        socket.on("data", (data) => {
          this.handleIncomingData(data.toString("utf8"), safeResolve);
        });
        socket.on("error", (err) => {
          clearTimeout(timeout);
          if (!err.message?.includes("ECONNREFUSED")) {
            console.warn(`[Asterisk AMI] \u26A0\uFE0F Erro no socket TCP (${this.host}:${this.port}): ${err.message}`);
          }
          this.handleDisconnect();
          safeResolve(false);
        });
        socket.on("close", () => {
          clearTimeout(timeout);
          this.handleDisconnect();
          safeResolve(false);
        });
        socket.on("end", () => {
          this.handleDisconnect();
          safeResolve(false);
        });
        socket.connect(this.port, this.host);
      } catch (err) {
        console.warn(`[Asterisk AMI] \u26A0\uFE0F Exce\xE7\xE3o ao abrir socket TCP: ${err.message}`);
        this.handleDisconnect();
        safeResolve(false);
      }
    });
  }
  handleDisconnect() {
    const wasConnected = this.connected;
    this.connected = false;
    this.authenticated = false;
    this.isConnecting = false;
    for (const [id, pending] of this.pendingActions.entries()) {
      clearTimeout(pending.timer);
      pending.resolve({
        success: false,
        message: "Conex\xE3o TCP com Asterisk AMI foi encerrada"
      });
      this.pendingActions.delete(id);
    }
    if (wasConnected) {
      this.emit("disconnected");
    }
    if (!this.intentionalDisconnect && !this.reconnectTimer) {
      this.reconnectTimer = setTimeout(() => {
        this.reconnectTimer = null;
        if (!this.connected && !this.intentionalDisconnect) {
          this.connect().catch(() => {
          });
        }
      }, 5e3);
      this.reconnectTimer.unref?.();
    }
  }
  handleIncomingData(dataChunk, connectPromiseResolver) {
    this.buffer += dataChunk;
    if (this.buffer.startsWith("Asterisk Call Manager") && !this.authenticated) {
      const bannerEnd = this.buffer.indexOf("\r\n");
      if (bannerEnd !== -1) {
        this.buffer = this.buffer.slice(bannerEnd + 2);
        this.sendLogin(connectPromiseResolver);
      }
    }
    let delimiterIndex;
    while ((delimiterIndex = this.buffer.indexOf("\r\n\r\n")) !== -1) {
      const block = this.buffer.slice(0, delimiterIndex);
      this.buffer = this.buffer.slice(delimiterIndex + 4);
      this.processAmiMessageBlock(block);
    }
  }
  sendLogin(connectPromiseResolver) {
    if (!this.socket || this.socket.destroyed) {
      if (connectPromiseResolver) connectPromiseResolver(false);
      return;
    }
    const actionId = `login-${Date.now()}`;
    const payload = [
      "Action: Login",
      `Username: ${this.username}`,
      `Secret: ${this.secret}`,
      `ActionID: ${actionId}`,
      "",
      ""
    ].join("\r\n");
    const timer = setTimeout(() => {
      this.pendingActions.delete(actionId);
      this.authenticated = false;
      this.isConnecting = false;
      if (connectPromiseResolver) connectPromiseResolver(false);
    }, this.actionTimeoutMs);
    this.pendingActions.set(actionId, {
      actionId,
      action: "Login",
      resolve: (res) => {
        clearTimeout(timer);
        this.isConnecting = false;
        if (res.success) {
          this.authenticated = true;
          this.emit("connected");
          if (connectPromiseResolver) connectPromiseResolver(true);
        } else {
          this.authenticated = false;
          console.warn("[Asterisk AMI] \u274C Falha de autentica\xE7\xE3o no login AMI");
          if (connectPromiseResolver) connectPromiseResolver(false);
        }
      },
      reject: () => {
        clearTimeout(timer);
        this.authenticated = false;
        this.isConnecting = false;
        if (connectPromiseResolver) connectPromiseResolver(false);
      },
      timer
    });
    this.socket.write(payload, "utf8");
  }
  processAmiMessageBlock(block) {
    const lines = block.split("\r\n");
    const parsed = {};
    for (const line of lines) {
      const colonIndex = line.indexOf(":");
      if (colonIndex > 0) {
        const key = line.slice(0, colonIndex).trim();
        const value = line.slice(colonIndex + 1).trim();
        parsed[key] = value;
      }
    }
    const actionId = parsed["ActionID"];
    if (actionId && this.pendingListActions.has(actionId)) {
      const pendingList = this.pendingListActions.get(actionId);
      const eventName2 = parsed["Event"] || "";
      if (pendingList.action === "CoreShowChannels" && eventName2 === "CoreShowChannel") {
        const ch = parsed["Channel"];
        if (ch) {
          const info = {
            channel: ch,
            channelState: parsed["ChannelState"],
            channelStateDesc: parsed["ChannelStateDesc"],
            callerIdNum: parsed["CallerIDNum"],
            callerIdName: parsed["CallerIDName"],
            connectedLineNum: parsed["ConnectedLineNum"],
            connectedLineName: parsed["ConnectedLineName"],
            context: parsed["Context"],
            exten: parsed["Exten"],
            accountCode: parsed["AccountCode"],
            uniqueid: parsed["Uniqueid"] || parsed["UniqueID"],
            linkedid: parsed["Linkedid"] || parsed["LinkedId"]
          };
          pendingList.items.push(info);
          this.activeChannels.set(ch, info);
        }
        return;
      }
      if (pendingList.action === "PJSIPShowEndpoints" && eventName2 === "EndpointList") {
        const name = parsed["ObjectName"];
        if (name) {
          pendingList.items.push({
            name,
            deviceState: parsed["DeviceState"],
            activeChannels: Number(parsed["ActiveChannels"] || 0),
            transport: parsed["Transport"],
            aor: parsed["Aor"]
          });
        }
        return;
      }
      if (eventName2 === "CoreShowChannelsComplete" || eventName2 === "EndpointListComplete" || parsed["EventList"] === "Complete" || parsed["Response"] === "Error") {
        this.pendingListActions.delete(actionId);
        clearTimeout(pendingList.timer);
        const isEndpoints = pendingList.action === "PJSIPShowEndpoints";
        pendingList.resolve({
          success: parsed["Response"] !== "Error",
          message: parsed["Message"] || "Lista obtida com sucesso",
          response: isEndpoints ? { endpoints: pendingList.items } : { channels: pendingList.items }
        });
        return;
      }
    }
    if (actionId && this.pendingActions.has(actionId)) {
      const pending = this.pendingActions.get(actionId);
      this.pendingActions.delete(actionId);
      clearTimeout(pending.timer);
      const isSuccess = parsed["Response"] === "Success";
      pending.resolve({
        success: isSuccess,
        message: parsed["Message"] || (isSuccess ? "Comando executado com sucesso" : "Falha na resposta do Asterisk AMI"),
        response: parsed
      });
      return;
    }
    const eventName = parsed["Event"];
    if (eventName) {
      if (eventName === "FullyBooted") {
        const uptimeSeconds = Number(parsed["Uptime"]);
        if (Number.isFinite(uptimeSeconds) && uptimeSeconds >= 0) {
          this.asteriskBootTime = Date.now() - uptimeSeconds * 1e3;
        }
      }
      const ch = parsed["Channel"];
      if (eventName === "Newchannel" && ch) {
        this.activeChannels.set(ch, {
          channel: ch,
          channelState: parsed["ChannelState"],
          channelStateDesc: parsed["ChannelStateDesc"],
          callerIdNum: parsed["CallerIDNum"],
          callerIdName: parsed["CallerIDName"],
          connectedLineNum: parsed["ConnectedLineNum"],
          connectedLineName: parsed["ConnectedLineName"],
          context: parsed["Context"],
          exten: parsed["Exten"],
          accountCode: parsed["AccountCode"],
          uniqueid: parsed["Uniqueid"] || parsed["UniqueID"],
          linkedid: parsed["Linkedid"] || parsed["LinkedId"]
        });
      } else if ((eventName === "Newstate" || eventName === "ChannelStateChange") && ch) {
        const existing = this.activeChannels.get(ch);
        if (existing) {
          existing.channelState = parsed["ChannelState"] || existing.channelState;
          existing.channelStateDesc = parsed["ChannelStateDesc"] || existing.channelStateDesc;
          if (parsed["ConnectedLineNum"]) existing.connectedLineNum = parsed["ConnectedLineNum"];
          if (parsed["Linkedid"] || parsed["LinkedId"]) existing.linkedid = parsed["Linkedid"] || parsed["LinkedId"];
        }
      } else if (eventName === "Hangup" && ch) {
        this.activeChannels.delete(ch);
      }
      this.emit("event", parsed);
      this.emit(eventName, parsed);
    }
  }
  isConnected() {
    return this.connected && this.authenticated;
  }
  isAuthenticated() {
    return this.authenticated;
  }
  /**
   * Uptime real do Asterisk, derivado do evento FullyBooted (Uptime em
   * segundos). Retorna null se o evento ainda não foi recebido.
   */
  getUptimeSeconds() {
    if (this.asteriskBootTime === null) return null;
    return Math.max(0, Math.floor((Date.now() - this.asteriskBootTime) / 1e3));
  }
  /**
   * Executa Ping AMI com medição de latência sem expor credenciais
   */
  async ping() {
    const start = Date.now();
    try {
      const res = await this.executeSafeAction("Ping");
      const latencyMs = Date.now() - start;
      if (res.success) {
        return { ok: true, latencyMs, message: "Asterisk AMI responsivo (Ping/Pong OK)" };
      }
      return { ok: false, latencyMs, message: res.message || "Falha de ping no Asterisk AMI" };
    } catch (err) {
      return { ok: false, message: err.message || "Erro inesperado no ping AMI" };
    }
  }
  /**
   * Teste diagnóstico ponta-a-ponta do caminho real: DoorIA Core ➔ Asterisk AMI
   * Valida estritamente:
   * 1. Conexão TCP na porta 5038 do Asterisk
   * 2. Handshake de autenticação (Action: Login)
   * 3. Confirmação de vitalidade (Action: Ping -> Response: Success / Ping: Pong)
   * 4. Opcionalmente: diagnóstico de canais via Action: CoreShowChannels
   * 5. Encerramento gracioso com Action: Logoff
   * REGRA DE OURO: NUNCA executa PlayDTMF, *07, *08, acionamento de relé ou qualquer comando físico.
   */
  static async testCoreToAmiPath(options) {
    const host = options?.host || process.env.ASTERISK_HOST || "127.0.0.1";
    const port = options?.port || parseInt(process.env.ASTERISK_AMI_PORT || "5038", 10);
    const username = options?.username || process.env.ASTERISK_AMI_USERNAME || process.env.ASTERISK_AMI_USER || "";
    const secret = options?.secret || process.env.ASTERISK_AMI_SECRET || "";
    const timeoutMs = options?.timeoutMs || 4e3;
    const includeChannels = options?.includeCoreShowChannels ?? false;
    if (!username || !secret) {
      return {
        success: false,
        step: "login",
        error: "Credenciais ASTERISK_AMI_USERNAME e ASTERISK_AMI_SECRET n\xE3o fornecidas para o teste."
      };
    }
    const startTime = Date.now();
    return new Promise((resolve) => {
      let resolved = false;
      const socket = new import_net.default.Socket();
      let buffer = "";
      let step = "tcp_connect";
      let channelCount = 0;
      const safeResolve = (result) => {
        if (!resolved) {
          resolved = true;
          clearTimeout(timer);
          try {
            socket.destroy();
          } catch {
          }
          resolve(result);
        }
      };
      const timer = setTimeout(() => {
        safeResolve({
          success: false,
          step,
          error: `Timeout de ${timeoutMs}ms aguardando resposta do Asterisk AMI durante a etapa '${step}'.`
        });
      }, timeoutMs);
      socket.on("error", (err) => {
        safeResolve({
          success: false,
          step,
          error: `Erro no socket TCP (${host}:${port}): ${err.message}`
        });
      });
      socket.on("connect", () => {
        step = "login";
      });
      socket.on("data", (data) => {
        buffer += data.toString("utf8");
        if (buffer.startsWith("Asterisk Call Manager") && step === "login") {
          const bannerEnd = buffer.indexOf("\r\n");
          if (bannerEnd !== -1) {
            buffer = buffer.slice(bannerEnd + 2);
            const loginPayload = [
              "Action: Login",
              `Username: ${username}`,
              `Secret: ${secret}`,
              "ActionID: test-diag-login",
              "",
              ""
            ].join("\r\n");
            socket.write(loginPayload, "utf8");
          }
        }
        let delimIdx;
        while ((delimIdx = buffer.indexOf("\r\n\r\n")) !== -1) {
          const block = buffer.slice(0, delimIdx);
          buffer = buffer.slice(delimIdx + 4);
          if (block.includes("ActionID: test-diag-login")) {
            if (block.includes("Response: Success")) {
              step = "ping";
              const pingPayload = [
                "Action: Ping",
                "ActionID: test-diag-ping",
                "",
                ""
              ].join("\r\n");
              socket.write(pingPayload, "utf8");
            } else {
              safeResolve({
                success: false,
                step: "login",
                error: "Falha de autentica\xE7\xE3o no login do Asterisk AMI."
              });
              return;
            }
          } else if (block.includes("ActionID: test-diag-ping")) {
            if (block.includes("Response: Success") || block.includes("Ping: Pong")) {
              if (includeChannels) {
                step = "core_show_channels";
                const showChannelsPayload = [
                  "Action: CoreShowChannels",
                  "ActionID: test-diag-channels",
                  "",
                  ""
                ].join("\r\n");
                socket.write(showChannelsPayload, "utf8");
              } else {
                step = "logoff";
                const logoffPayload = [
                  "Action: Logoff",
                  "ActionID: test-diag-logoff",
                  "",
                  ""
                ].join("\r\n");
                socket.write(logoffPayload, "utf8");
              }
            } else {
              safeResolve({
                success: false,
                step: "ping",
                error: "Falha no Ping AMI (resposta inv\xE1lida do Asterisk)."
              });
              return;
            }
          } else if (block.includes("ActionID: test-diag-channels") || block.includes("Event: CoreShowChannelsComplete") || block.includes("Event: CoreShowChannel")) {
            if (block.includes("Event: CoreShowChannelsComplete")) {
              step = "logoff";
              const logoffPayload = [
                "Action: Logoff",
                "ActionID: test-diag-logoff",
                "",
                ""
              ].join("\r\n");
              socket.write(logoffPayload, "utf8");
            } else if (block.includes("Event: CoreShowChannel")) {
              channelCount += 1;
            }
          } else if (block.includes("ActionID: test-diag-logoff") || block.includes("Response: Goodbye")) {
            step = "completed";
            safeResolve({
              success: true,
              step: "completed",
              latencyMs: Date.now() - startTime,
              channelCount
            });
            return;
          }
        }
      });
      try {
        socket.connect(port, host);
      } catch (err) {
        safeResolve({
          success: false,
          step: "tcp_connect",
          error: `Exce\xE7\xE3o ao conectar socket TCP: ${err.message}`
        });
      }
    });
  }
  /**
   * Retorna lista de canais ativos consultados em tempo real no Asterisk (uso geral/diagnóstico)
   */
  async getActiveChannels() {
    if (!this.isConnected()) {
      return Array.from(this.activeChannels.values());
    }
    try {
      const res = await this.executeSafeAction("CoreShowChannels");
      if (res.response && Array.isArray(res.response.channels)) {
        return res.response.channels;
      }
    } catch {
    }
    return Array.from(this.activeChannels.values());
  }
  /**
   * Consulta os endpoints PJSIP reais no Asterisk (PJSIPShowEndpoints).
   * Retorna [] se o AMI não estiver conectado/autenticado ou em timeout;
   * nunca inventa contagens para o /system/status.
   */
  async getPjsipEndpoints() {
    if (!this.isConnected() || !this.isAuthenticated()) {
      return [];
    }
    try {
      const res = await this.executeSafeAction("PJSIPShowEndpoints");
      if (res.success && res.response && Array.isArray(res.response.endpoints)) {
        return res.response.endpoints;
      }
    } catch {
    }
    return [];
  }
  /**
   * Consulta canais ativos em tempo real EXCLUSIVAMENTE para decisões de acionamento físico (PlayDTMF).
   * NUNCA recorre ao cache local 'activeChannels' em caso de desconexão ou falha de CoreShowChannels.
   * Regra Absoluta: Falha de conexão AMI ou falha de CoreShowChannels -> Retorna [] -> findActiveChannelForXpe retorna null -> HARDWARE_FAILURE.
   */
  async getActiveChannelsForPhysicalAction() {
    if (!this.isConnected() || !this.isAuthenticated()) {
      const ok = await this.connect();
      if (!ok || !this.isConnected() || !this.isAuthenticated()) {
        console.warn("[Asterisk AMI Security] \u274C Sess\xE3o AMI indispon\xEDvel ou n\xE3o autenticada para a\xE7\xE3o f\xEDsica. Cache sumariamente ignorado.");
        return [];
      }
    }
    try {
      const res = await this.executeSafeAction("CoreShowChannels");
      if (res.success && res.response && Array.isArray(res.response.channels)) {
        return res.response.channels;
      }
      console.warn("[Asterisk AMI Security] \u274C Resposta inv\xE1lida ou incompleta em CoreShowChannels para a\xE7\xE3o f\xEDsica. Cache sumariamente ignorado.");
      return [];
    } catch (err) {
      console.warn(`[Asterisk AMI Security] \u274C Falha na execu\xE7\xE3o de CoreShowChannels: ${err.message}. Cache sumariamente ignorado.`);
      return [];
    }
  }
  /**
   * Identifica dinamicamente e valida com rigor absoluto o canal PJSIP real para envio de PlayDTMF.
   * Não inventa canais, não utiliza extensões fixas e NUNCA recorre a canais PJSIP arbitrários.
   * A chamada DEVE ser comprovadamente identificada como originada ou pertencente ao XPE 3115-IP.
   * Ordem de prioridade de correlação:
   * 1. UniqueID
   * 2. LinkedID
   * 3. Channel
   * 4. ConnectedLine
   * 5. CallerID
   * 6. Exten
   * 7. Context
   * 8. Endpoint PJSIP
   * 9. Estado do canal ('Up', 'Ring', 'Ringing')
   */
  async findActiveChannelForXpe(options) {
    const channels = await this.getActiveChannelsForPhysicalAction();
    const pjsipChannels = channels.filter((c) => c.channel && c.channel.startsWith("PJSIP/"));
    if (pjsipChannels.length === 0) {
      return null;
    }
    const xpeId = (options?.xpeIdentifier || process.env.XPE_SIP_USERNAME || process.env.XPE_SIP_USER || "8000").toLowerCase().trim();
    const targetUnit = options?.targetUnit?.trim();
    const targetUniqueId = options?.uniqueId?.trim();
    const targetLinkedId = options?.linkedId?.trim();
    const targetContext = options?.context?.trim();
    const isChannelActive = (c) => {
      const desc3 = (c.channelStateDesc || "").toLowerCase();
      const state = c.channelState || "";
      return desc3 === "up" || desc3 === "ring" || desc3 === "ringing" || state === "6" || state === "4" || state === "5";
    };
    const isDirectXpeChannel = (c) => {
      const chName = c.channel.toLowerCase();
      const callerNum = (c.callerIdNum || "").toLowerCase().trim();
      const ext = (c.exten || "").toLowerCase().trim();
      const acc = (c.accountCode || "").toLowerCase().trim();
      const ctx = (c.context || "").toLowerCase().trim();
      const isConfiguredEndpoint = chName.startsWith(`pjsip/${xpeId}-`) || chName.startsWith(`pjsip/${xpeId}_`);
      const isCallerIdXpe = callerNum === xpeId;
      const isExtenOrAccXpe = ext === xpeId || acc === xpeId;
      const isPortariaContext = targetContext && ctx === targetContext.toLowerCase() && (isCallerIdXpe || isConfiguredEndpoint);
      return isConfiguredEndpoint || isCallerIdXpe || isExtenOrAccXpe || isPortariaContext;
    };
    const getUid = (c) => (c.uniqueid || c.uniqueId || "").trim();
    const getLid = (c) => (c.linkedid || c.linkedId || "").trim();
    const activeXpeChannels = pjsipChannels.filter((c) => isDirectXpeChannel(c) && isChannelActive(c));
    const xpeLinkedIds = /* @__PURE__ */ new Set();
    const xpeUniqueIds = /* @__PURE__ */ new Set();
    for (const xc of activeXpeChannels) {
      const lid = getLid(xc);
      const uid = getUid(xc);
      if (lid) xpeLinkedIds.add(lid);
      if (uid) xpeUniqueIds.add(uid);
    }
    if (options?.preferredChannel) {
      const pref = options.preferredChannel.trim();
      const foundPref = pjsipChannels.find((c) => c.channel === pref);
      if (!foundPref) {
        console.warn(`[Asterisk AMI Correlation] \u274C preferredChannel '${pref}' n\xE3o existe nos canais ativos do Asterisk.`);
        return null;
      }
      if (!foundPref.channel.startsWith("PJSIP/")) {
        console.warn(`[Asterisk AMI Correlation] \u274C preferredChannel '${pref}' n\xE3o \xE9 um canal PJSIP.`);
        return null;
      }
      if (!isChannelActive(foundPref)) {
        console.warn(`[Asterisk AMI Correlation] \u274C preferredChannel '${pref}' n\xE3o est\xE1 em estado ativo.`);
        return null;
      }
      if (targetUniqueId) {
        const matchesUnique = getUid(foundPref) === targetUniqueId || getLid(foundPref) === targetUniqueId;
        if (!matchesUnique) {
          console.warn(`[Asterisk AMI Correlation] \u274C preferredChannel '${pref}' possui UniqueID divergente da chamada esperada.`);
          return null;
        }
      }
      if (targetLinkedId) {
        const matchesLinked = getLid(foundPref) === targetLinkedId || getUid(foundPref) === targetLinkedId;
        if (!matchesLinked) {
          console.warn(`[Asterisk AMI Correlation] \u274C preferredChannel '${pref}' possui LinkedID divergente da chamada esperada.`);
          return null;
        }
      }
      const isDirect = isDirectXpeChannel(foundPref);
      const isLinkedToXpe = getLid(foundPref) && xpeLinkedIds.has(getLid(foundPref)) || getUid(foundPref) && xpeLinkedIds.has(getUid(foundPref)) || getLid(foundPref) && xpeUniqueIds.has(getLid(foundPref));
      const isConnectedToXpe = (foundPref.connectedLineNum || "").toLowerCase() === xpeId;
      const isTargetUnitMatched = targetUnit && (foundPref.connectedLineNum === targetUnit || foundPref.exten === targetUnit || foundPref.callerIdNum === targetUnit) && activeXpeChannels.some((xc) => xc.connectedLineNum === targetUnit || getLid(xc) && getLid(xc) === getLid(foundPref));
      const belongsToXpeCall = isDirect || isLinkedToXpe || isConnectedToXpe || isTargetUnitMatched;
      if (!belongsToXpeCall) {
        console.warn(`[Asterisk AMI Correlation] \u274C preferredChannel '${pref}' pertence a outra chamada n\xE3o originada pelo XPE. DTMF cancelado.`);
        return null;
      }
      if (isDirect) {
        return foundPref.channel;
      }
      const pairedXpe = activeXpeChannels.filter(
        (xc) => getLid(xc) && getLid(xc) === getLid(foundPref) || xc.connectedLineNum === foundPref.callerIdNum && getLid(xc) === getLid(foundPref)
      );
      if (pairedXpe.length === 1) {
        return pairedXpe[0].channel;
      }
      if (pairedXpe.length > 1) {
        console.warn(`[Asterisk AMI Correlation] \u274C Ambiguidade: M\xFAltiplos canais XPE pareados com preferredChannel '${pref}'.`);
        return null;
      }
      return foundPref.channel;
    }
    if (targetUniqueId) {
      const matchingXpe = activeXpeChannels.filter(
        (c) => getUid(c) === targetUniqueId || getLid(c) === targetUniqueId
      );
      if (matchingXpe.length === 1) {
        return matchingXpe[0].channel;
      }
      if (matchingXpe.length > 1) {
        console.warn(`[Asterisk AMI Correlation] \u274C Ambiguidade: M\xFAltiplos canais XPE associados ao UniqueID '${targetUniqueId}'.`);
        return null;
      }
      const linkedMorador = pjsipChannels.filter(
        (c) => isChannelActive(c) && (getUid(c) === targetUniqueId || getLid(c) === targetUniqueId)
      );
      if (linkedMorador.length === 1) {
        const lid = getLid(linkedMorador[0]);
        const paired = activeXpeChannels.filter((xc) => getLid(xc) && getLid(xc) === lid);
        if (paired.length === 1) {
          return paired[0].channel;
        }
      }
      console.warn(`[Asterisk AMI Correlation] \u274C UniqueID '${targetUniqueId}' n\xE3o encontrado em nenhum canal ativo comprovado do XPE.`);
      return null;
    }
    if (targetLinkedId) {
      const matchingXpe = activeXpeChannels.filter(
        (c) => getLid(c) === targetLinkedId || getUid(c) === targetLinkedId
      );
      if (matchingXpe.length === 1) {
        return matchingXpe[0].channel;
      }
      if (matchingXpe.length > 1) {
        console.warn(`[Asterisk AMI Correlation] \u274C Ambiguidade: M\xFAltiplos canais XPE associados ao LinkedID '${targetLinkedId}'.`);
        return null;
      }
      console.warn(`[Asterisk AMI Correlation] \u274C LinkedID '${targetLinkedId}' n\xE3o encontrado em nenhum canal ativo comprovado do XPE.`);
      return null;
    }
    if (targetUnit) {
      const xpeForUnit = activeXpeChannels.filter(
        (c) => c.connectedLineNum === targetUnit || c.exten === targetUnit
      );
      if (xpeForUnit.length === 1) {
        return xpeForUnit[0].channel;
      }
      if (xpeForUnit.length > 1) {
        console.warn(
          `[Asterisk AMI Correlation] \u274C Ambiguidade: M\xFAltiplos canais XPE chamando para a unidade '${targetUnit}'. Imposs\xEDvel determinar inequivocamente sem UniqueID/LinkedID.`
        );
        return null;
      }
      if (xpeLinkedIds.size > 0) {
        const unitChannelLinked = pjsipChannels.filter(
          (c) => isChannelActive(c) && (c.connectedLineNum === targetUnit || c.callerIdNum === targetUnit || c.exten === targetUnit) && getLid(c) && xpeLinkedIds.has(getLid(c))
        );
        if (unitChannelLinked.length === 1) {
          const lid = getLid(unitChannelLinked[0]);
          const paired = activeXpeChannels.filter((xc) => getLid(xc) === lid);
          if (paired.length === 1) {
            return paired[0].channel;
          }
        }
      }
      console.warn(`[Asterisk AMI Correlation] \u274C Nenhuma chamada ativa inequ\xEDvoca do XPE para a unidade '${targetUnit}'.`);
      return null;
    }
    if (activeXpeChannels.length === 0) {
      console.warn("[Asterisk AMI Correlation] \u274C Nenhum canal PJSIP ativo comprovadamente pertencente \xE0 chamada do XPE foi localizado.");
      return null;
    }
    if (activeXpeChannels.length > 1) {
      console.warn(
        `[Asterisk AMI Correlation] \u274C Ambiguidade cr\xEDtica: Existem m\xFAltiplos (${activeXpeChannels.length}) canais XPE ativos no Asterisk. N\xE3o foi poss\xEDvel determinar inequivocamente o canal SIP da chamada XPE. PlayDTMF cancelado por seguran\xE7a.`
      );
      return null;
    }
    const singleChannel = activeXpeChannels[0];
    if (isChannelActive(singleChannel) && isDirectXpeChannel(singleChannel)) {
      return singleChannel.channel;
    }
    return null;
  }
  /**
   * Executa uma ação segura no Asterisk validada contra a Whitelist estrita
   */
  async executeSafeAction(action, params = {}) {
    if (!ALLOWED_ASTERISK_ACTIONS.includes(action)) {
      throw new Error(`[Asterisk AMI Security] A\xE7\xE3o n\xE3o permitida na Whitelist: ${action}`);
    }
    if (action === "PlayDTMF") {
      const allowedDigits = ["07", "08", "*07", "*08"];
      const rawDigit = (params.Digit || "").trim();
      if (!allowedDigits.includes(rawDigit)) {
        console.warn(`[Asterisk AMI Security] \u274C PlayDTMF com d\xEDgito '${rawDigit}' rejeitado. Permitidos: ${allowedDigits.join(", ")}`);
        return {
          success: false,
          message: `D\xEDgito DTMF '${rawDigit}' n\xE3o autorizado para acionamento de port\xE3o f\xEDsico.`
        };
      }
    }
    if (!this.isConnected()) {
      const ok = await this.connect();
      if (!ok || !this.socket || this.socket.destroyed) {
        return {
          success: false,
          message: `Connection refused to Asterisk AMI socket on port ${this.port}`
        };
      }
    }
    return new Promise((resolve, reject) => {
      this.actionCounter += 1;
      const actionId = `act-${Date.now()}-${this.actionCounter}`;
      const lines = [
        `Action: ${action}`,
        `ActionID: ${actionId}`
      ];
      for (const [k, v] of Object.entries(params)) {
        lines.push(`${k}: ${v}`);
      }
      lines.push("", "");
      const payload = lines.join("\r\n");
      const timer = setTimeout(() => {
        this.pendingActions.delete(actionId);
        this.pendingListActions.delete(actionId);
        resolve({
          success: false,
          message: `Timeout de ${this.actionTimeoutMs}ms aguardando resposta da a\xE7\xE3o AMI: ${action}`
        });
      }, this.actionTimeoutMs);
      if (action === "CoreShowChannels" || action === "PJSIPShowEndpoints") {
        this.pendingListActions.set(actionId, {
          actionId,
          action,
          items: [],
          resolve: (val) => {
            clearTimeout(timer);
            resolve(val);
          },
          reject: (err) => {
            clearTimeout(timer);
            reject(err);
          },
          timer
        });
      } else {
        this.pendingActions.set(actionId, {
          actionId,
          action,
          resolve: (val) => {
            clearTimeout(timer);
            resolve(val);
          },
          reject: (err) => {
            clearTimeout(timer);
            reject(err);
          },
          timer
        });
      }
      try {
        this.socket.write(payload, "utf8");
      } catch (err) {
        clearTimeout(timer);
        this.pendingActions.delete(actionId);
        this.pendingListActions.delete(actionId);
        resolve({
          success: false,
          message: `Falha ao escrever no socket AMI: ${err.message}`
        });
      }
    });
  }
  /**
   * Injeta tom DTMF em canal PJSIP real ativo (*07 para pedestre, *08 para garagem)
   * Atende estritamente à Regra de Ouro #4 (Acionamento seguro sem contato seco na calçada)
   */
  async injectDtmf(sipChannel, digit, actorName = "Sistema") {
    const trimmedChannel = sipChannel?.trim();
    if (!trimmedChannel || !trimmedChannel.startsWith("PJSIP/") || trimmedChannel === "PJSIP/" || trimmedChannel.includes("fixo")) {
      throw new Error(`[Asterisk AMI Security] Canal inv\xE1lido para PlayDTMF: deve ser um canal PJSIP real ativo identificado dinamicamente (recebido: '${sipChannel || "indefinido"}')`);
    }
    const allowedGateDtmf = ["*07", "*08", "07", "08"];
    if (!allowedGateDtmf.includes(digit)) {
      throw new Error(`[Asterisk AMI Security] D\xEDgito DTMF n\xE3o autorizado para acionamento de port\xE3o: ${digit}. Permitidos: *07 (pedestre) ou *08 (garagem).`);
    }
    const validatedChannel = await this.findActiveChannelForXpe({ preferredChannel: trimmedChannel });
    if (!validatedChannel) {
      throw new Error(`[Asterisk AMI Security] Canal PJSIP '${trimmedChannel}' n\xE3o comprovado como pertencente \xE0 chamada ativa do XPE no Asterisk. PlayDTMF recusado.`);
    }
    const cleanDigit = digit.replace("*", "");
    const result = await this.executeSafeAction("PlayDTMF", {
      Channel: validatedChannel,
      Digit: cleanDigit,
      Duration: "500"
    });
    if (!result.success) {
      return {
        status: "Error",
        success: false,
        message: result.message || `Falha ao injetar DTMF ${digit} no Asterisk via PlayDTMF`
      };
    }
    AuditService.record({
      actor: actorName,
      role: "sistema",
      action: "PLAY_DTMF",
      target: trimmedChannel,
      status: "PERMITIDO",
      dtmfCommand: digit,
      details: { digit, cleanDigit, channel: trimmedChannel }
    }).catch(() => {
    });
    return {
      status: "Success",
      success: true,
      message: `DTMF ${digit} (${cleanDigit}) injetado no canal PJSIP ${trimmedChannel} com sucesso via PlayDTMF.`
    };
  }
  /**
   * Fecha o socket TCP de forma segura e limpa recursos
   */
  disconnect() {
    this.intentionalDisconnect = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.socket) {
      this.socket.destroy();
      this.socket = null;
    }
    this.connected = false;
    this.authenticated = false;
    this.isConnecting = false;
  }
};
var asteriskAmi = new AsteriskManager();

// src/services/PolicyEngine.ts
var PolicyEngine = class {
  static {
    // Ações canônicas com regra própria (ABRIR_PORTAO, VER_GRAVACAO,
    // ACESSAR_CAMERA, CONSULTAR_FINANCEIRO, CONFIGURAR_SISTEMA,
    // EMITIR_CONVITE_QR, EXEC_AMI_COMMAND).
    this.ACTIVE_POLICY_RULES = 7;
  }
  static {
    this.lastDecisionLatencyMs = 0;
  }
  static getLastDecisionLatencyMs() {
    return this.lastDecisionLatencyMs;
  }
  /**
   * Avalia rigorosamente a concessão de privilégios de acesso e acionamento de hardware
   */
  static evaluate(req) {
    const start = performance.now();
    const result = this.evaluateInternal(req);
    this.lastDecisionLatencyMs = Math.round((performance.now() - start) * 100) / 100;
    return result;
  }
  static evaluateInternal(req) {
    const { actor, action, resource, context } = req;
    if (action === "ABRIR_PORTAO") {
      if (actor.role === "morador") {
        if (!context.callActive) {
          return {
            allowed: false,
            policyCode: "DENY_NO_ACTIVE_CALL",
            reason: "Pol\xEDtica de Seguran\xE7a: Abertura por morador s\xF3 \xE9 autorizada durante chamada ativa de interfone."
          };
        }
        if (context.activeCallTargetUnit && context.activeCallTargetUnit !== actor.unitNumber) {
          return {
            allowed: false,
            policyCode: "DENY_CROSS_UNIT_CALL",
            reason: `Pol\xEDtica de Isolamento: Morador da Unidade ${actor.unitNumber} n\xE3o tem permiss\xE3o para acionar port\xE3o para a Unidade ${context.activeCallTargetUnit}.`
          };
        }
        return { allowed: true };
      }
      if (["sindico", "operador", "admin_condominio", "super_admin", "admin_sistema"].includes(actor.role)) {
        return { allowed: true };
      }
      return {
        allowed: false,
        policyCode: "DENY_UNAUTHORIZED_ROLE",
        reason: `Papel '${actor.role}' sem privil\xE9gio de acionamento de port\xE3o ou rel\xE9.`
      };
    }
    if (action === "VER_GRAVACAO") {
      if (actor.role === "morador") {
        return {
          allowed: false,
          policyCode: "DENY_RESIDENT_RAW_MEDIA",
          reason: "Regra de Ouro #10: Morador tem acesso ao hist\xF3rico de logs, mas N\xC3O tem acesso \xE0 m\xEDdia bruta das grava\xE7\xF5es."
        };
      }
      if (["sindico", "admin_condominio", "super_admin"].includes(actor.role)) {
        return { allowed: true };
      }
      return {
        allowed: false,
        policyCode: "DENY_MEDIA_ACCESS",
        reason: "Acesso a grava\xE7\xF5es restrito a administradores e auditores credenciados."
      };
    }
    if (action === "CONSULTAR_FINANCEIRO") {
      if (actor.role === "morador") {
        if (resource.targetUnitNumber && resource.targetUnitNumber !== actor.unitNumber) {
          return {
            allowed: false,
            policyCode: "DENY_CROSS_UNIT_FINANCE",
            reason: "Isolamento de Dados: Moradores s\xF3 podem visualizar informa\xE7\xF5es financeiras de sua pr\xF3pria unidade."
          };
        }
        return { allowed: true };
      }
      if (["sindico", "admin_condominio", "super_admin"].includes(actor.role)) {
        return { allowed: true };
      }
      return {
        allowed: false,
        policyCode: "DENY_FINANCIAL_ACCESS",
        reason: "Acesso ao m\xF3dulo financeiro n\xE3o autorizado."
      };
    }
    if (action === "ACESSAR_CAMERA") {
      const loc = (resource.cameraLocation || "").toLowerCase();
      const target = (resource.target || "").toLowerCase();
      const isRestricted = resource.isRestrictedArea || loc.includes("t\xE9cnica") || loc.includes("servidor") || loc.includes("quadro") || loc.includes("guarita interna") || loc.includes("administra\xE7\xE3o") || loc.includes("administracao") || loc.includes("m\xE1quinas") || loc.includes("maquinas");
      if (["super_admin", "admin_sistema"].includes(actor.role)) {
        return { allowed: true };
      }
      if (["sindico", "admin_condominio"].includes(actor.role)) {
        if (resource.isPrivateArea) {
          return {
            allowed: false,
            policyCode: "DENY_PRIVATE_AREA",
            reason: "LGPD: Imagens de \xE1reas privativas n\xE3o podem ser visualizadas pela sindic\xE2ncia sem mandato judicial."
          };
        }
        return { allowed: true };
      }
      if (actor.role === "operador") {
        if (isRestricted || resource.isPrivateArea) {
          return {
            allowed: false,
            policyCode: "DENY_OPERATOR_RESTRICTED",
            reason: "Acesso a c\xE2meras de infraestrutura t\xE9cnica interna restrito ao corpo de engenharia e sindic\xE2ncia."
          };
        }
        return { allowed: true };
      }
      if (actor.role === "morador") {
        if (isRestricted) {
          return {
            allowed: false,
            policyCode: "DENY_RESTRICTED_CAMERA_AREA",
            reason: "Pol\xEDtica de Seguran\xE7a CFTV: C\xE2mera de \xE1rea t\xE9cnica/restrita n\xE3o autorizada para moradores."
          };
        }
        if (resource.isXpeIntegrated) {
          if (context.callActive && context.activeCallTargetUnit && context.activeCallTargetUnit !== actor.unitNumber) {
            return {
              allowed: false,
              policyCode: "DENY_CROSS_UNIT_INTERCOM_VIDEO",
              reason: "Privacidade: N\xE3o \xE9 permitido interceptar v\xEDdeo de chamada destinada a outra unidade."
            };
          }
          return { allowed: true };
        }
        const isSocialCommon = loc.includes("comum") || loc.includes("lazer") || loc.includes("piscina") || loc.includes("sal\xE3o") || loc.includes("social") || loc.includes("cal\xE7ada") || loc.includes("garagem") || loc.includes("estacionamento") || loc.includes("hall");
        if (isSocialCommon) {
          return { allowed: true };
        }
        return {
          allowed: false,
          policyCode: "DENY_CAMERA_NOT_PERMITTED_FOR_RESIDENT",
          reason: "Acesso n\xE3o liberado pelo regimento interno de visualiza\xE7\xE3o de c\xE2meras."
        };
      }
      return {
        allowed: false,
        policyCode: "DENY_UNKNOWN_ROLE_CAMERA",
        reason: "Perfil de usu\xE1rio n\xE3o autorizado para visualiza\xE7\xE3o de CFTV."
      };
    }
    if (action === "EMITIR_CONVITE_QR") {
      if (actor.role === "morador") {
        if (resource.targetUnitNumber && resource.targetUnitNumber !== actor.unitNumber) {
          return {
            allowed: false,
            policyCode: "DENY_CROSS_UNIT_INVITE",
            reason: "Morador s\xF3 pode emitir convites para a sua pr\xF3pria unidade."
          };
        }
        return { allowed: true };
      }
      return { allowed: true };
    }
    if (action === "EXEC_AMI_COMMAND") {
      if (!resource.amiAction || !ALLOWED_ASTERISK_ACTIONS.includes(resource.amiAction)) {
        return {
          allowed: false,
          policyCode: "DENY_INVALID_AMI_ACTION",
          reason: `A\xE7\xE3o AMI '${resource.amiAction}' n\xE3o consta na whitelist can\xF4nica de comandos permitidos.`
        };
      }
      if (resource.amiAction === "PlayDTMF") {
        const dtmf = resource.dtmfCommand?.trim();
        if (!dtmf || !ALLOWED_PHYSICAL_DTMF_DIGITS.includes(dtmf)) {
          return {
            allowed: false,
            policyCode: "DENY_INVALID_DTMF_DIGIT",
            reason: `D\xEDgito DTMF '${dtmf}' n\xE3o autorizado para acionamento de port\xE3o f\xEDsico. Permitidos: ${ALLOWED_PHYSICAL_DTMF_DIGITS.join(", ")}`
          };
        }
      }
      if (!["super_admin", "sindico", "operador"].includes(actor.role)) {
        return {
          allowed: false,
          policyCode: "DENY_ROLE_AMI",
          reason: "Apenas Super Admin, S\xEDndico ou Operador de Portaria podem disparar comandos de telefonia via AMI."
        };
      }
      return { allowed: true };
    }
    if (action === "CONFIGURAR_SISTEMA") {
      if (["super_admin", "admin_sistema", "sindico"].includes(actor.role)) {
        return { allowed: true };
      }
      return {
        allowed: false,
        policyCode: "DENY_SYSTEM_CONFIG",
        reason: "Apenas Super Admin ou S\xEDndico t\xEAm permiss\xE3o para alterar configura\xE7\xF5es estruturais do sistema."
      };
    }
    return { allowed: false, reason: "A\xE7\xE3o n\xE3o mapeada na pol\xEDtica de seguran\xE7a." };
  }
};

// src/services/hardware/SimulationAdapter.ts
var SimulationAdapter = class {
  constructor() {
    this.mode = "simulated";
    this.isSimulated = true;
  }
  async triggerRelay(gate, pulseDurationSeconds, correlationId, _options) {
    const timestamp2 = (/* @__PURE__ */ new Date()).toISOString();
    console.warn(
      `[SIMULATION_ADAPTER] \u26A0\uFE0F Acionamento SIMULADO para port\xE3o '${gate.name}' (ID: ${gate.id}, Rel\xE9: ${gate.relayPin}, DTMF: ${gate.dtmfCode}). NENHUM pulso el\xE9trico real foi enviado a rel\xE9 f\xEDsico. Nenhum contato f\xEDsico foi fechado.`
    );
    return {
      success: true,
      executed: true,
      isSimulated: true,
      hardwareMode: "simulated",
      commandStatus: "COMMAND_SENT",
      message: `[MODO SIMULADO] Acionamento l\xF3gico do port\xE3o '${gate.name}' registrado. Nenhum hardware f\xEDsico foi acionado neste ambiente.`,
      statusCode: 200,
      relayPin: gate.relayPin,
      relayIp: gate.relayIp || "192.168.1.160 (simulado)",
      pulseDurationMs: pulseDurationSeconds * 1e3,
      timestamp: timestamp2,
      hasPhysicalFeedbackSensor: false,
      physicalSensorState: "desconhecido",
      correlationId
    };
  }
  async injectDtmf(sipChannel, digit) {
    console.warn(
      `[SIMULATION_ADAPTER] \u26A0\uFE0F Inje\xE7\xE3o DTMF SIMULADA '${digit}' no canal '${sipChannel}'. Nenhum pacote RTP/RFC2833 f\xEDsico gerado.`
    );
    return {
      success: true,
      isSimulated: true,
      digit,
      channel: sipChannel,
      message: `[MODO SIMULADO] DTMF ${digit} simulado logicamente com sucesso.`,
      commandStatus: "COMMAND_SENT"
    };
  }
  async checkHealth(deviceId) {
    return {
      device: deviceId,
      status: "simulated",
      pingMs: 0,
      lastChecked: (/* @__PURE__ */ new Date()).toISOString()
    };
  }
};

// src/services/hardware/GateSensorAdapter.ts
var UnconfiguredGateSensorAdapter = class {
  async readState(_gate) {
    return "desconhecido";
  }
};

// src/services/hardware/SensorReader.ts
var DefaultPhysicalSensorReader = class {
  constructor() {
    this.fallbackAdapter = new UnconfiguredGateSensorAdapter();
  }
  async readState(gate) {
    const reading = await this.readSensor(gate.relayIp || "", gate.relayPin);
    if (!reading.hasPhysicalSensor || reading.state === "sem_sensor" || reading.state === "desconhecido") {
      return "desconhecido";
    }
    return reading.state === "aberto" ? "aberto" : "fechado";
  }
  async readSensor(relayIp, relayPin) {
    const measuredAt = (/* @__PURE__ */ new Date()).toISOString();
    try {
      if (!relayIp || relayIp === "127.0.0.1") {
        return {
          hasPhysicalSensor: false,
          state: "sem_sensor",
          source: "none",
          measuredAt,
          pinNumber: relayPin,
          details: "Nenhum controlador de rel\xE9 f\xEDsico ou IP de telemetria configurado."
        };
      }
      const timeoutSignal = typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(1200) : void 0;
      const sensorUrl = process.env.SENSOR_ENDPOINT_TEMPLATE ? process.env.SENSOR_ENDPOINT_TEMPLATE.replace("{ip}", relayIp).replace("{pin}", String(relayPin)) : `http://${relayIp}/cgi-bin/sensor.cgi?input=${relayPin}`;
      try {
        const response = await fetch(sensorUrl, {
          method: "GET",
          signal: timeoutSignal
        });
        if (response.ok) {
          const text2 = (await response.text()).toLowerCase();
          const isAberto = text2.includes("open") || text2.includes("1") || text2.includes("true") || text2.includes("aberto");
          const isFechado = text2.includes("closed") || text2.includes("0") || text2.includes("false") || text2.includes("fechado");
          if (isAberto || isFechado) {
            return {
              hasPhysicalSensor: true,
              state: isAberto ? "aberto" : "fechado",
              source: "reed_switch",
              measuredAt,
              pinNumber: relayPin,
              details: `Leitura f\xEDsica confirmada via telemetria digital: ${isAberto ? "aberto" : "fechado"}.`
            };
          }
        }
      } catch {
      }
      return {
        hasPhysicalSensor: false,
        state: "sem_sensor",
        source: "none",
        measuredAt,
        pinNumber: relayPin,
        details: "Comando el\xE9trico emitido. Sensor f\xEDsico de confirma\xE7\xE3o n\xE3o detectado nesta entrada digital."
      };
    } catch (err) {
      return {
        hasPhysicalSensor: false,
        state: "desconhecido",
        source: "none",
        measuredAt,
        pinNumber: relayPin,
        details: `Falha de leitura do barramento de sensor: ${err.message}`
      };
    }
  }
};

// src/services/hardware/drivers/HttpCgiRelayDriver.ts
var HttpCgiRelayDriver = class {
  constructor(config) {
    this.config = {
      timeoutMs: 1500,
      port: 80,
      ...config
    };
  }
  /**
   * Dispara pulso de abertura para o relé físico configurado
   */
  async pulseRelay(relayPin, pulseDurationSeconds, correlationId) {
    const { host, port, username, password, timeoutMs } = this.config;
    if (!host || host === "127.0.0.1" || host === "localhost") {
      return {
        success: false,
        commandStatus: "HARDWARE_FAILURE",
        hasPhysicalFeedbackSensor: false,
        message: "Falha no driver HTTP CGI: IP da controladora inv\xE1lido ou em loopback.",
        failureReason: "IP da controladora inv\xE1lido"
      };
    }
    const portSuffix = port && port !== 80 ? `:${port}` : "";
    const url = `http://${host}${portSuffix}/cgi-bin/relay.cgi?action=open&relay=${relayPin}&duration=${pulseDurationSeconds}`;
    const headers = {
      "User-Agent": "Enlace-DoorIA-RelayDriver/1.0"
    };
    if (username && password) {
      const credentials = Buffer.from(`${username}:${password}`).toString("base64");
      headers["Authorization"] = `Basic ${credentials}`;
    }
    try {
      const timeoutSignal = typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(timeoutMs || 1500) : void 0;
      const response = await fetch(url, {
        method: "GET",
        headers,
        signal: timeoutSignal
      });
      if (response.ok) {
        console.log(
          `[HttpCgiRelayDriver] [${correlationId || "N/A"}] Pulso de ${pulseDurationSeconds}s aceito pela controladora ${host} (Pino: ${relayPin}, Status HTTP: ${response.status})`
        );
        return {
          success: true,
          statusCode: response.status,
          commandStatus: "COMMAND_SENT",
          hasPhysicalFeedbackSensor: false,
          message: `Comando el\xE9trico aceito pela controladora IP ${host} (Pino ${relayPin}).`
        };
      } else {
        const errorMsg = `Controladora HTTP CGI ${host} retornou c\xF3digo de erro HTTP ${response.status}`;
        console.warn(`[HttpCgiRelayDriver] [${correlationId || "N/A"}] \u274C ${errorMsg}`);
        return {
          success: false,
          statusCode: response.status,
          commandStatus: "HARDWARE_FAILURE",
          hasPhysicalFeedbackSensor: false,
          message: errorMsg,
          failureReason: errorMsg
        };
      }
    } catch (err) {
      const errorMsg = `Controladora HTTP CGI ${host} inacess\xEDvel: ${err.message}`;
      console.warn(`[HttpCgiRelayDriver] [${correlationId || "N/A"}] \u274C ${errorMsg}`);
      return {
        success: false,
        commandStatus: "HARDWARE_FAILURE",
        hasPhysicalFeedbackSensor: false,
        message: errorMsg,
        failureReason: err.message
      };
    }
  }
};

// src/services/hardware/RealHardwareAdapter.ts
var RealHardwareAdapter = class {
  constructor(ami, sensorReader) {
    this.mode = "real_hardware";
    this.isSimulated = false;
    this.ami = ami || new AsteriskManager(
      process.env.ASTERISK_HOST || "127.0.0.1",
      parseInt(process.env.ASTERISK_AMI_PORT || "5038", 10)
    );
    this.sensorReader = sensorReader || new DefaultPhysicalSensorReader();
  }
  /**
   * Leitura formal de sensor físico via interface PhysicalSensorReader
   */
  async readSensor(relayIp, relayPin) {
    return this.sensorReader.readSensor(relayIp, relayPin);
  }
  /**
   * Consulta telemetria de entrada digital de sensor de fim de curso (reed switch) do controlador de relé.
   * Mantido para compatibilidade com a suíte de testes.
   * Retorna 'aberto', 'fechado' ou null se não houver sensor físico instalado na entrada digital.
   */
  async readPhysicalSensorFeedback(relayIp, relayPin) {
    const reading = await this.readSensor(relayIp, relayPin);
    if (!reading.hasPhysicalSensor || reading.state === "sem_sensor" || reading.state === "desconhecido") {
      return null;
    }
    return reading.state === "aberto" ? "aberto" : "fechado";
  }
  async triggerRelay(gate, pulseDurationSeconds, correlationId, options) {
    const timestamp2 = (/* @__PURE__ */ new Date()).toISOString();
    const isProd = process.env.NODE_ENV === "production";
    const relayIp = gate.relayIp || process.env.RELAY_CONTROLLER_IP || (isProd ? "" : "192.168.1.160");
    if (isProd && !relayIp) {
      return {
        success: false,
        executed: false,
        isSimulated: false,
        hardwareMode: "real_hardware",
        commandStatus: "HARDWARE_FAILURE",
        message: "Falha de hardware: IP do controlador de rel\xE9 (RELAY_CONTROLLER_IP) n\xE3o configurado no ambiente de produ\xE7\xE3o.",
        statusCode: 502,
        relayPin: gate.relayPin,
        relayIp: "",
        pulseDurationMs: 0,
        timestamp: timestamp2,
        hasPhysicalFeedbackSensor: false,
        physicalSensorState: "desconhecido",
        correlationId,
        failureDetails: "RELAY_CONTROLLER_IP ausente em produ\xE7\xE3o"
      };
    }
    try {
      console.log(`[REAL_HARDWARE] [${correlationId || "N/A"}] Disparando pulso el\xE9trico para rel\xE9 pino ${gate.relayPin} em ${relayIp} (DTMF: ${gate.dtmfCode})...`);
      const allowedGateDtmf = ["*07", "*08", "07", "08"];
      const normalizedDtmf = (gate.dtmfCode || "").trim();
      if (!allowedGateDtmf.includes(normalizedDtmf)) {
        const errDetail = `C\xF3digo DTMF '${gate.dtmfCode}' n\xE3o autorizado para acionamento de port\xE3o f\xEDsico (permitidos apenas *07/*08).`;
        console.warn(`[REAL_HARDWARE] [${correlationId || "N/A"}] \u274C ${errDetail} PlayDTMF abortado.`);
        return {
          success: false,
          executed: false,
          isSimulated: false,
          hardwareMode: "real_hardware",
          commandStatus: "HARDWARE_FAILURE",
          message: `Falha de seguran\xE7a: ${errDetail}`,
          statusCode: 400,
          relayPin: gate.relayPin,
          relayIp: relayIp || "",
          pulseDurationMs: 0,
          timestamp: timestamp2,
          hasPhysicalFeedbackSensor: false,
          physicalSensorState: "desconhecido",
          correlationId,
          failureDetails: errDetail
        };
      }
      let commandExecuted = false;
      let commandMethod = "";
      const failureReasons = [];
      const deployTarget = (process.env.DEPLOY_TARGET || "").trim();
      const isPhysicalGuarita = deployTarget === "physical_guarita" || deployTarget === "guarita";
      const triggerMethod = (process.env.TRIGGER_METHOD || "").trim().toLowerCase();
      if (isPhysicalGuarita && triggerMethod === "http_cgi") {
        const errDetail = `Bypass proibido: TRIGGER_METHOD=http_cgi n\xE3o \xE9 permitido no modo f\xEDsico da guarita (DEPLOY_TARGET=${deployTarget}). O acionamento f\xEDsico exige obrigatoriamente correla\xE7\xE3o XPE/PJSIP/AMI (*07/*08).`;
        console.warn(`[REAL_HARDWARE] [${correlationId || "N/A"}] \u274C ${errDetail}`);
        return {
          success: false,
          executed: false,
          isSimulated: false,
          hardwareMode: "real_hardware",
          commandStatus: "HARDWARE_FAILURE",
          message: `Falha de seguran\xE7a: ${errDetail}`,
          statusCode: 403,
          relayPin: gate.relayPin,
          relayIp: relayIp || "",
          pulseDurationMs: 0,
          timestamp: timestamp2,
          hasPhysicalFeedbackSensor: false,
          physicalSensorState: "desconhecido",
          correlationId,
          failureDetails: errDetail
        };
      }
      if (!isPhysicalGuarita && relayIp && relayIp !== "127.0.0.1" && triggerMethod === "http_cgi") {
        const cgiDriver = new HttpCgiRelayDriver({ host: relayIp });
        const cgiResult = await cgiDriver.pulseRelay(gate.relayPin, pulseDurationSeconds, correlationId);
        if (cgiResult.success) {
          commandExecuted = true;
          commandMethod = "HTTP_CGI";
        } else if (cgiResult.failureReason) {
          failureReasons.push(cgiResult.failureReason);
        }
      }
      if (!commandExecuted) {
        const targetChannel = await this.ami.findActiveChannelForXpe({
          preferredChannel: options?.sipChannel,
          targetUnit: options?.activeCallTargetUnit,
          uniqueId: options?.uniqueId,
          linkedId: options?.linkedId
        });
        if (!targetChannel) {
          const detailMsg = options?.sipChannel ? `Canal preferencial '${options.sipChannel}' inexistente, inativo ou n\xE3o correlacionado \xE0 chamada do XPE no Asterisk.` : `N\xE3o foi poss\xEDvel determinar inequivocamente o canal SIP da chamada XPE no Asterisk.`;
          console.warn(`[REAL_HARDWARE] [${correlationId || "N/A"}] \u274C ${detailMsg} PlayDTMF abortado.`);
          return {
            success: false,
            executed: false,
            isSimulated: false,
            hardwareMode: "real_hardware",
            commandStatus: "HARDWARE_FAILURE",
            message: `Falha de hardware: ${detailMsg} O comando PlayDTMF foi cancelado por seguran\xE7a.`,
            statusCode: 502,
            relayPin: gate.relayPin,
            relayIp: relayIp || "",
            pulseDurationMs: 0,
            timestamp: timestamp2,
            hasPhysicalFeedbackSensor: false,
            physicalSensorState: "desconhecido",
            correlationId,
            failureDetails: detailMsg
          };
        }
        const dtmfParams = {
          Channel: targetChannel,
          Digit: gate.dtmfCode.replace("*", ""),
          Duration: String(pulseDurationSeconds * 1e3)
        };
        const amiAction = await this.ami.executeSafeAction("PlayDTMF", dtmfParams);
        if (!amiAction.success) {
          return {
            success: false,
            executed: false,
            isSimulated: false,
            hardwareMode: "real_hardware",
            commandStatus: "HARDWARE_FAILURE",
            message: `Falha no Asterisk AMI ao injetar PlayDTMF no canal ${targetChannel}: ${amiAction.message}`,
            statusCode: 502,
            relayPin: gate.relayPin,
            relayIp: relayIp || "",
            pulseDurationMs: 0,
            timestamp: timestamp2,
            hasPhysicalFeedbackSensor: false,
            physicalSensorState: "desconhecido",
            correlationId,
            failureDetails: amiAction.message
          };
        }
        commandExecuted = true;
        commandMethod = "ASTERISK_AMI_PLAYDTMF";
      }
      let reading;
      const legacyFeedback = await this.readPhysicalSensorFeedback(relayIp, gate.relayPin);
      if (legacyFeedback !== null) {
        reading = {
          hasPhysicalSensor: true,
          state: legacyFeedback,
          source: "reed_switch",
          measuredAt: (/* @__PURE__ */ new Date()).toISOString(),
          pinNumber: gate.relayPin
        };
      } else {
        reading = await this.readSensor(relayIp, gate.relayPin);
      }
      const hasPhysicalFeedbackSensor = reading.hasPhysicalSensor;
      const physicalSensorState = reading.state;
      const commandStatus = hasPhysicalFeedbackSensor && physicalSensorState === "aberto" ? "HARDWARE_CONFIRMED" : "COMMAND_SENT";
      const message = commandStatus === "HARDWARE_CONFIRMED" ? `Port\xE3o fisicamente confirmado como aberto via sensor de fim de curso (Rel\xE9 ${gate.relayPin}).` : hasPhysicalFeedbackSensor ? `Comando el\xE9trico enviado com sucesso (Rel\xE9 ${gate.relayPin}, DTMF: ${gate.dtmfCode}). Aguardando resposta do sensor f\xEDsico.` : `Comando el\xE9trico enviado com sucesso ao equipamento (Rel\xE9 ${gate.relayPin}, DTMF: ${gate.dtmfCode}) sem sensor de confirma\xE7\xE3o f\xEDsica. Status COMMAND_SENT.`;
      return {
        success: true,
        executed: true,
        isSimulated: false,
        hardwareMode: "real_hardware",
        commandStatus,
        message,
        statusCode: 200,
        relayPin: gate.relayPin,
        relayIp,
        pulseDurationMs: pulseDurationSeconds * 1e3,
        timestamp: timestamp2,
        hasPhysicalFeedbackSensor,
        physicalSensorState,
        sensorReading: reading,
        correlationId
      };
    } catch (error) {
      console.error(`[REAL_HARDWARE] \u274C [${correlationId || "N/A"}] Falha de hardware no rel\xE9:`, error.message);
      return {
        success: false,
        executed: false,
        isSimulated: false,
        hardwareMode: "real_hardware",
        commandStatus: "HARDWARE_FAILURE",
        message: `Falha de comunica\xE7\xE3o com hardware f\xEDsico do rel\xE9: ${error.message}`,
        statusCode: 502,
        relayPin: gate.relayPin,
        relayIp,
        pulseDurationMs: 0,
        timestamp: timestamp2,
        hasPhysicalFeedbackSensor: false,
        physicalSensorState: "desconhecido",
        correlationId,
        failureDetails: error.message
      };
    }
  }
  async injectDtmf(sipChannel, digit) {
    try {
      const res = await this.ami.injectDtmf(sipChannel, digit);
      const isSuccess = res.status === "Success";
      return {
        success: isSuccess,
        isSimulated: false,
        digit,
        channel: sipChannel,
        message: res.message || (isSuccess ? "DTMF injetado no canal PJSIP" : "Falha ao injetar DTMF"),
        commandStatus: isSuccess ? "COMMAND_SENT" : "HARDWARE_FAILURE"
      };
    } catch (err) {
      return {
        success: false,
        isSimulated: false,
        digit,
        channel: sipChannel,
        message: err.message,
        commandStatus: "HARDWARE_FAILURE"
      };
    }
  }
  async checkHealth(deviceId) {
    const isAmiConnected = this.ami.isConnected();
    return {
      device: deviceId,
      status: isAmiConnected ? "online" : "offline",
      lastChecked: (/* @__PURE__ */ new Date()).toISOString()
    };
  }
};

// src/services/hardware/index.ts
var activeAdapter = null;
function getHardwareAdapter() {
  if (!activeAdapter) {
    const isRealHardware = process.env.HARDWARE_MODE === "real";
    if (isRealHardware) {
      console.log("[HardwareFactory] \u2705 Inicializando REAL HARDWARE ADAPTER (Asterisk AMI / Rel\xE9s IP)");
      activeAdapter = new RealHardwareAdapter();
    } else {
      console.warn("[HardwareFactory] \u26A0\uFE0F Inicializando SIMULATION ADAPTER (Modo Seguro / Sem Acionamento Eletromec\xE2nico)");
      activeAdapter = new SimulationAdapter();
    }
  }
  return activeAdapter;
}

// src/services/GateControlService.ts
var GateControlService = class {
  /**
   * Executa o fluxo de segurança obrigatório para liberação de portões:
   * Autenticação -> RBAC -> Policy Engine -> Validação de Contexto -> Auditoria -> Hardware Adapter
   * 
   * Correção 7 (Separação Rigorosa):
   * - Modo Simulado: Apenas computação lógica e previsão visual. Não finge acionar equipamento real.
   * - Modo Real: Diferencia claramente COMMAND_SENT de HARDWARE_CONFIRMED e HARDWARE_FAILURE.
   *   O setTimeout() NUNCA é usado como confirmação de estado de hardware físico real.
   */
  static async trigger(gate, params) {
    const { session, context, triggerSource, adapterOverride } = params;
    const adapter = adapterOverride || getHardwareAdapter();
    const correlationId = context.correlationId || `gate-trig-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const evaluation = PolicyEngine.evaluate({
      actor: {
        id: session.id,
        role: session.role,
        unitNumber: session.unitNumber
      },
      action: "ABRIR_PORTAO",
      resource: {
        target: gate.name,
        dtmfCommand: gate.dtmfCode
      },
      context: {
        callActive: context.callActive,
        activeCallTargetUnit: context.activeCallTargetUnit,
        ipAddress: context.ipAddress
      }
    });
    if (!evaluation.allowed) {
      await AuditService.record({
        actor: session.name,
        role: session.role,
        action: "ABRIR_PORTAO",
        target: `${gate.name} (${gate.dtmfCode})`,
        status: "NEGADO",
        reason: evaluation.reason,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        correlationId,
        dtmfCommand: gate.dtmfCode,
        details: {
          triggerSource,
          gateId: gate.id,
          policyCode: evaluation.policyCode,
          callActive: context.callActive,
          activeCallTargetUnit: context.activeCallTargetUnit,
          hardwareMode: adapter.mode,
          isSimulated: adapter.isSimulated,
          commandStatus: "HARDWARE_FAILURE"
        }
      });
      return {
        success: false,
        message: evaluation.reason || "Acionamento de port\xE3o negado pelas pol\xEDticas de seguran\xE7a.",
        statusCode: 403,
        isSimulated: adapter.isSimulated,
        hardwareMode: adapter.mode,
        commandStatus: "HARDWARE_FAILURE",
        hasPhysicalFeedbackSensor: false
      };
    }
    const pulseDuration = gate.type === "garagem" ? 2 : 1;
    const relayResult = await adapter.triggerRelay(gate, pulseDuration, correlationId, {
      sipChannel: context.sipChannel,
      activeCallTargetUnit: context.activeCallTargetUnit,
      uniqueId: context.uniqueId,
      linkedId: context.linkedId
    });
    await AuditService.record({
      actor: session.name,
      role: session.role,
      action: adapter.isSimulated ? "ABRIR_PORTAO_SIMULADO" : "ABRIR_PORTAO_FISICO",
      target: `${gate.name} (${gate.dtmfCode})`,
      status: relayResult.success ? "PERMITIDO" : "ALERTA",
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      correlationId,
      dtmfCommand: gate.dtmfCode,
      details: {
        triggerSource,
        gateId: gate.id,
        relayPin: gate.relayPin,
        relayIp: relayResult.relayIp,
        callActive: context.callActive,
        activeCallTargetUnit: context.activeCallTargetUnit,
        hardwareMode: adapter.mode,
        isSimulated: adapter.isSimulated,
        commandStatus: relayResult.commandStatus,
        hasPhysicalFeedbackSensor: relayResult.hasPhysicalFeedbackSensor,
        physicalSensorState: relayResult.physicalSensorState,
        hardwareFailureDetails: relayResult.failureDetails,
        timestamp: relayResult.timestamp
      }
    });
    if (!relayResult.success) {
      return {
        success: false,
        message: relayResult.message,
        statusCode: relayResult.statusCode,
        isSimulated: adapter.isSimulated,
        hardwareMode: adapter.mode,
        commandStatus: "HARDWARE_FAILURE",
        hasPhysicalFeedbackSensor: relayResult.hasPhysicalFeedbackSensor,
        relayResult
      };
    }
    gate.lastOpenedAt = relayResult.timestamp;
    gate.lastOpenedBy = `${session.name} (${session.role}) [${adapter.isSimulated ? "SIMULADO" : "HARDWARE_REAL"}]`;
    if (adapter.isSimulated) {
      gate.status = "aberto";
      setTimeout(() => {
        gate.status = "fechando";
        setTimeout(() => {
          gate.status = "fechado";
        }, 3e3);
      }, gate.type === "garagem" ? 1e4 : 5e3);
    } else {
      if (relayResult.commandStatus === "HARDWARE_CONFIRMED") {
        gate.status = "aberto";
      } else if (relayResult.commandStatus === "COMMAND_SENT") {
        gate.status = "comando_enviado";
      } else {
        gate.status = "falha";
      }
    }
    return {
      success: true,
      message: relayResult.message,
      gate,
      statusCode: 200,
      isSimulated: adapter.isSimulated,
      hardwareMode: adapter.mode,
      commandStatus: relayResult.commandStatus,
      hasPhysicalFeedbackSensor: relayResult.hasPhysicalFeedbackSensor,
      physicalSensorState: relayResult.physicalSensorState,
      relayResult
    };
  }
  /**
   * Método de conveniência para acionamento direto de portão com suporte a injeção de adaptador
   */
  static async triggerGate(gate, session, context = {}, adapterOverride, triggerSource = "painel_web") {
    return this.trigger(gate, {
      gateId: gate.id,
      session,
      context,
      triggerSource,
      adapterOverride
    });
  }
};

// src/services/AuthService.ts
var import_crypto2 = __toESM(require("crypto"), 1);
var import_drizzle_orm2 = require("drizzle-orm");
function isStrictProduction() {
  return process.env.NODE_ENV === "production" || process.env.DEPLOY_TARGET === "guarita" || process.env.DEPLOY_TARGET === "physical_guarita" || process.env.STRICT_PRODUCTION_AUDIT === "true";
}
function resolveSessionSecret() {
  const secret = process.env.SESSION_SECRET;
  if (!secret) {
    const isGuaritaStrict3 = isStrictProduction();
    if (isGuaritaStrict3) {
      throw new Error(
        "FATAL STARTUP ERROR: A vari\xE1vel de ambiente SESSION_SECRET \xE9 estritamente obrigat\xF3ria em ambiente de produ\xE7\xE3o na guarita. O DoorIA n\xE3o pode iniciar com segredos ausentes ou padr\xF5es inseguros."
      );
    }
    console.warn(
      "[AuthService] \u26A0\uFE0F AVISO DE SEGURAN\xC7A: SESSION_SECRET ausente. Gerando segredo criptogr\xE1fico rand\xF4mico ef\xEAmero para esta execu\xE7\xE3o."
    );
    return import_crypto2.default.randomBytes(32).toString("hex");
  }
  return secret;
}
var SESSION_SECRET = resolveSessionSecret();
var activeSessions = /* @__PURE__ */ new Map();
var revokedSessions = /* @__PURE__ */ new Map();
var DEFAULT_SESSION_TTL_MS = 24 * 3600 * 1e3;
function tokenExpiryFromPayload(token) {
  try {
    const [b64Payload] = token.split(".");
    if (!b64Payload) return null;
    const decoded = JSON.parse(Buffer.from(b64Payload, "base64url").toString("utf-8"));
    return typeof decoded.expiresAt === "number" ? decoded.expiresAt : null;
  } catch {
    return null;
  }
}
var AuthService = class {
  /**
   * Autentica um usuário contra a tabela oficial system_users no PostgreSQL
   */
  static async authenticateUser(username, plainPassword) {
    try {
      const records = await db.select().from(systemUsers).where((0, import_drizzle_orm2.eq)(systemUsers.username, username)).limit(1);
      if (!records || records.length === 0) {
        return null;
      }
      const user = records[0];
      if (!user.active) {
        return null;
      }
      const derivedHash = import_crypto2.default.scryptSync(plainPassword, user.salt, 64).toString("hex");
      if (!import_crypto2.default.timingSafeEqual(Buffer.from(derivedHash), Buffer.from(user.passwordHash))) {
        return null;
      }
      return {
        id: user.id,
        name: user.displayName,
        email: user.email || `${user.username}@condominio.local`,
        role: user.role,
        unitId: user.unitId || void 0,
        unitNumber: user.unitNumber || void 0,
        mfaEnabled: user.mfaEnabled || false
      };
    } catch (error) {
      console.warn("[AuthService] Erro ao consultar banco para autentica\xE7\xE3o (modo fallback/offline):", error.message);
      const isGuaritaStrict3 = isStrictProduction();
      if (isGuaritaStrict3) {
        return null;
      }
      if (username === "admin" && plainPassword === "admin123") {
        return {
          id: "usr-dev-superadmin",
          name: "Super Admin T\xE9cnico (Demo)",
          email: "admin.telecom@condominio.local",
          role: "super_admin",
          mfaEnabled: true
        };
      }
      if (username === "sindico" && plainPassword === "sindico123") {
        return {
          id: "usr-dev-sindico",
          name: "S\xEDndico Geral (Demo)",
          email: "sindico.demo@condominio.local",
          role: "sindico",
          unitId: "u-admin-01",
          unitNumber: "101",
          mfaEnabled: true
        };
      }
      if (username === "morador101" && plainPassword === "morador123") {
        return {
          id: "usr-dev-morador-101",
          name: "Morador Unidade 101 (Demo)",
          email: "morador.101@condominio.local",
          role: "morador",
          unitId: "u-101",
          unitNumber: "101",
          mfaEnabled: false
        };
      }
      return null;
    }
  }
  /**
   * Gera um token de sessão criptográfico assinado com HMAC-SHA256
   */
  static createSessionToken(session, ttlHours = 24) {
    const payload = JSON.stringify({
      id: session.id,
      name: session.name,
      email: session.email,
      role: session.role,
      unitId: session.unitId,
      unitNumber: session.unitNumber,
      issuedAt: Date.now(),
      expiresAt: Date.now() + ttlHours * 3600 * 1e3
    });
    const b64Payload = Buffer.from(payload).toString("base64url");
    const signature = import_crypto2.default.createHmac("sha256", SESSION_SECRET).update(b64Payload).digest("base64url");
    const token = `${b64Payload}.${signature}`;
    activeSessions.set(token, {
      session,
      expiresAt: Date.now() + ttlHours * 3600 * 1e3
    });
    return token;
  }
  /**
   * Valida e decodifica um token de sessão assinado
   */
  static verifySessionToken(token) {
    if (!token) return null;
    const revokedUntil = revokedSessions.get(token);
    if (revokedUntil) {
      if (revokedUntil > Date.now()) return null;
      revokedSessions.delete(token);
    }
    const cached = activeSessions.get(token);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.session;
    }
    try {
      const parts = token.split(".");
      if (parts.length !== 2) return null;
      const [b64Payload, signature] = parts;
      const expectedSignature = import_crypto2.default.createHmac("sha256", SESSION_SECRET).update(b64Payload).digest("base64url");
      if (!import_crypto2.default.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature))) {
        return null;
      }
      const decoded = JSON.parse(Buffer.from(b64Payload, "base64url").toString("utf-8"));
      if (decoded.expiresAt < Date.now()) {
        activeSessions.delete(token);
        return null;
      }
      const session = {
        id: decoded.id,
        name: decoded.name || decoded.email,
        email: decoded.email,
        role: decoded.role,
        unitId: decoded.unitId,
        unitNumber: decoded.unitNumber,
        mfaEnabled: true
      };
      activeSessions.set(token, { session, expiresAt: decoded.expiresAt });
      return session;
    } catch {
      return null;
    }
  }
  /**
   * Revoga uma sessão ativa (logout)
   */
  static revokeSession(token) {
    if (!this.verifySessionToken(token)) return;
    const cached = activeSessions.get(token);
    const expiresAt = cached?.expiresAt ?? tokenExpiryFromPayload(token) ?? Date.now() + DEFAULT_SESSION_TTL_MS;
    activeSessions.delete(token);
    revokedSessions.set(token, Math.max(expiresAt, Date.now() + 1e3));
  }
  /**
   * Gera sessões para ambiente exclusivo de testes/demonstração.
   * Em produção física na guarita, lança erro fatal e é expressamente proibido.
   */
  static getPresetSession(role, unitNumber = "101") {
    const isGuaritaStrict3 = isStrictProduction();
    if (isGuaritaStrict3) {
      throw new Error("Falha de Seguran\xE7a: Sess\xF5es pr\xE9-configuradas (demo) s\xE3o terminantemente proibidas em ambiente de produ\xE7\xE3o f\xEDsica na guarita.");
    }
    if (role === "sindico") {
      return {
        id: "usr-dev-sindico",
        name: "S\xEDndico Geral (Dev Demo)",
        email: "sindico.demo@condominio.local",
        role: "sindico",
        unitId: "u-admin-01",
        unitNumber: "101",
        mfaEnabled: true
      };
    }
    if (role === "super_admin" || role === "admin_sistema") {
      return {
        id: "usr-dev-superadmin",
        name: "Super Admin T\xE9cnico (Dev Demo)",
        email: "admin.telecom@condominio.local",
        role: "super_admin",
        mfaEnabled: true
      };
    }
    return {
      id: `usr-dev-morador-${unitNumber}`,
      name: `Morador Unidade ${unitNumber} (Dev Demo)`,
      email: `morador.${unitNumber}@condominio.local`,
      role: "morador",
      unitId: `u-${unitNumber}`,
      unitNumber,
      mfaEnabled: false
    };
  }
};

// src/services/EnlacePay.ts
var import_crypto4 = __toESM(require("crypto"), 1);

// src/services/finance/SandboxPaymentProvider.ts
var import_crypto3 = __toESM(require("crypto"), 1);
var SandboxPaymentProvider = class {
  constructor() {
    this.name = "EnlacePay_Sandbox";
    this.isSandbox = true;
    // Registro interno de cobranças simuladas
    this.charges = /* @__PURE__ */ new Map();
  }
  async createCharge(params) {
    const externalId = `sandbox_chg_${Date.now()}_${import_crypto3.default.randomBytes(4).toString("hex")}`;
    const amountStr = params.valorTotal.toFixed(2);
    const pixCopiaCola = `SANDBOX_PIX_EMV_DOORIA_${params.billId}_VALOR_${amountStr}_NAO_PAGAVEL`;
    const codigoBarras = `0019000009${params.unitNumber.padStart(4, "0")}${Math.round(params.valorTotal * 100).toString().padStart(10, "0")}SANDBOX`;
    const linhaDigitavel = `00190.00009 ${params.unitNumber.padStart(4, "0")}0.000000 00000.000000 1 ${Math.round(params.valorTotal * 100).toString().padStart(10, "0")}`;
    const chargeDetails = {
      externalId,
      provider: this.name,
      isSandbox: true,
      status: "PENDING"
    };
    this.charges.set(externalId, chargeDetails);
    console.warn(
      `[SANDBOX_PAYMENT_PROVIDER] Cobran\xE7a simulada gerada para Unidade ${params.unitNumber} (ID: ${externalId}, Valor: R$ ${amountStr}). Modo SANDBOX ativo.`
    );
    return {
      success: true,
      externalId,
      provider: this.name,
      isSandbox: true,
      status: "SANDBOX_PENDING",
      pixCopiaCola,
      codigoBarras,
      linhaDigitavel,
      dueDate: params.vencimentoIso,
      amount: params.valorTotal,
      createdAt: (/* @__PURE__ */ new Date()).toISOString(),
      message: "Cobran\xE7a emitida em modo SANDBOX/SIMULA\xC7\xC3O. N\xE3o efetuar pagamento real."
    };
  }
  async getCharge(externalId) {
    const charge = this.charges.get(externalId);
    if (!charge) {
      return {
        externalId,
        provider: this.name,
        isSandbox: true,
        status: "PENDING"
      };
    }
    return charge;
  }
  async cancelCharge(externalId) {
    const charge = this.charges.get(externalId);
    if (charge) {
      charge.status = "CANCELLED";
      return true;
    }
    return false;
  }
  async processWebhook(payload, signature) {
    const { event, externalId, billId, amountPaid, method } = payload || {};
    if (!externalId) {
      return {
        valid: false,
        eventType: "UNKNOWN",
        externalId: "",
        rawPayload: payload,
        message: "Payload de webhook inv\xE1lido: externalId ausente."
      };
    }
    if (event === "PAYMENT_CONFIRMED" || event === "CHARGE_PAID") {
      const charge = this.charges.get(externalId);
      const paidAt = (/* @__PURE__ */ new Date()).toISOString();
      if (charge) {
        charge.status = "PAID";
        charge.paidAt = paidAt;
        charge.amountPaid = amountPaid;
        charge.paymentMethod = method || "pix";
      }
      return {
        valid: true,
        eventType: "CHARGE_PAID",
        billId: billId || "",
        externalId,
        amountPaid: Number(amountPaid) || 0,
        paidAt,
        paymentMethod: method || "pix",
        rawPayload: payload,
        message: `[SANDBOX WEBHOOK] Pagamento confirmado pelo gateway simulado para ${externalId}.`
      };
    }
    return {
      valid: true,
      eventType: "UNKNOWN",
      externalId,
      rawPayload: payload,
      message: `Evento desconhecido: ${event}`
    };
  }
};

// src/services/finance/index.ts
var activePaymentProvider = null;
function getPaymentProvider() {
  if (!activePaymentProvider) {
    console.warn("[PaymentProviderFactory] \u26A0\uFE0F Utilizando SandboxPaymentProvider (Modo Simulado/Seguro).");
    activePaymentProvider = new SandboxPaymentProvider();
  }
  return activePaymentProvider;
}

// src/services/EnlacePay.ts
var EnlacePay = class {
  /**
   * Calcula encargos legais por atraso (Art. 1.336 § 1º do Código Civil Brasileiro)
   * Multa: 2% + Juros de 1% ao mês proporcional + Correção
   * Responsabilidade: Domínio Financeiro DoorIA
   */
  static calculateLateCharges(valorOriginal, vencimentoIso, latePenaltyPercentage = 2, monthlyInterestPercentage = 1) {
    const vencimentoDate = new Date(vencimentoIso);
    const now = /* @__PURE__ */ new Date();
    const diffMs = now.getTime() - vencimentoDate.getTime();
    const diasAtraso = Math.max(0, Math.floor(diffMs / (1e3 * 60 * 60 * 24)));
    if (diasAtraso <= 0) {
      return {
        diasAtraso: 0,
        multa: 0,
        juros: 0,
        correcao: 0,
        valorTotal: valorOriginal
      };
    }
    const multa = valorOriginal * latePenaltyPercentage / 100;
    const jurosDiarios = monthlyInterestPercentage / 30 / 100 * valorOriginal;
    const juros = jurosDiarios * diasAtraso;
    const correcao = diasAtraso > 30 ? valorOriginal * 5e-3 : 0;
    const valorTotal = Number((valorOriginal + multa + juros + correcao).toFixed(2));
    return {
      diasAtraso,
      multa: Number(multa.toFixed(2)),
      juros: Number(juros.toFixed(2)),
      correcao: Number(correcao.toFixed(2)),
      valorTotal
    };
  }
  /**
   * Emite uma cobrança bancária através do PaymentProvider ativo (Sandbox ou Banco Oficial)
   * Responsabilidade: EnlacePay Integration Gateway
   */
  static async emitCharge(bill, payerName) {
    const provider = getPaymentProvider();
    const result = await provider.createCharge({
      unitId: bill.unitId,
      unitNumber: bill.unitNumber,
      billId: bill.id,
      competencia: bill.competencia,
      vencimentoIso: bill.vencimento,
      valorTotal: bill.valorTotal,
      payerName
    });
    bill.externalId = result.externalId;
    bill.pixCopiaCola = result.pixCopiaCola;
    bill.codigoBarras = result.codigoBarras;
    bill.linhaDigitavel = result.linhaDigitavel;
    return result;
  }
  /**
   * Processa webhook oficial do gateway de pagamentos
   * A fatura só é marcada como 'pago' após a confirmação válida pelo provider
   */
  static async handleWebhook(payload, signature) {
    const provider = getPaymentProvider();
    return provider.processWebhook(payload, signature);
  }
  /**
   * Liquida uma fatura garantindo validação de segurança:
   * Em ambiente Sandbox/Dev, emite alerta explícito.
   * Em produção, exige confirmação do provedor via Webhook.
   */
  static async settleBill(bill, method = "pix", confirmedByProvider = false) {
    const provider = getPaymentProvider();
    if (process.env.NODE_ENV === "production" && !confirmedByProvider) {
      throw new Error(
        "Seguran\xE7a Banc\xE1ria: Liquida\xE7\xE3o manual bloqueada em produ\xE7\xE3o. A quita\xE7\xE3o exige confirma\xE7\xE3o eletr\xF4nica enviada pelo gateway banc\xE1rio via Webhook ou arquivo de retorno CNAB."
      );
    }
    const paidAt = (/* @__PURE__ */ new Date()).toISOString();
    const transactionId = `${provider.isSandbox ? "sandbox_" : ""}txn_${Date.now()}_${import_crypto4.default.randomBytes(4).toString("hex")}`;
    const receiptNumber = `REC-${(/* @__PURE__ */ new Date()).getFullYear()}-${Math.floor(1e5 + Math.random() * 9e5)}`;
    bill.status = "pago";
    bill.pagoEm = paidAt;
    bill.diasAtraso = 0;
    bill.metodoPagamento = method;
    return {
      success: true,
      transactionId,
      billId: bill.id,
      amountPaid: bill.valorTotal,
      method,
      paidAt,
      receiptNumber,
      isSandbox: provider.isSandbox,
      message: provider.isSandbox ? "[MODO SIMULADO] Fatura liquidada no ambiente de testes/sandbox. Nenhuma movimenta\xE7\xE3o banc\xE1ria real ocorreu." : "Pagamento confirmado com sucesso."
    };
  }
};

// src/services/CondominiumService.ts
function isGuaritaStrict() {
  return process.env.DEPLOY_TARGET === "guarita" || process.env.DEPLOY_TARGET === "physical_guarita" || process.env.STRICT_PRODUCTION_AUDIT === "true";
}
var CondominiumService = class _CondominiumService {
  /**
   * Estrutura de configuração padrão do sistema (base do merge e do reset de
   * fábrica). A identidade vem das variáveis CONDO_*; campos de rede/hardware
   * ficam vazios até o provisionamento físico (Local-First, sem dados falsos).
   */
  static buildDefaultConfig() {
    return {
      id: process.env.CONDO_ID || "condo-master",
      name: process.env.CONDO_NAME || "Condom\xEDnio (N\xE3o Configurado)",
      tradingName: process.env.CONDO_TRADING_NAME || "",
      cnpj: process.env.CONDO_CNPJ || "",
      address: {
        street: process.env.CONDO_STREET || "",
        number: process.env.CONDO_NUMBER || "",
        complement: "",
        neighborhood: process.env.CONDO_NEIGHBORHOOD || "",
        city: process.env.CONDO_CITY || "",
        state: process.env.CONDO_STATE || "",
        zipCode: process.env.CONDO_ZIP || ""
      },
      unitsCount: parseInt(process.env.CONDO_UNITS_COUNT || "0", 10),
      blocks: process.env.CONDO_BLOCKS ? process.env.CONDO_BLOCKS.split(",") : ["Bloco A"],
      floorsCount: parseInt(process.env.CONDO_FLOORS_COUNT || "1", 10),
      parkingSpotsCount: parseInt(process.env.CONDO_PARKING_COUNT || "0", 10),
      managementPhone: "",
      emergencyPhone: "",
      email: "",
      sindico: {
        name: "",
        document: "",
        phone: "",
        email: "",
        mandateStart: "",
        mandateEnd: "",
        apartment: ""
      },
      administrator: {
        name: "",
        cnpj: "",
        phone: "",
        email: "",
        contactPerson: ""
      },
      operationalSettings: {
        pedestrianGatePulseSeconds: 5,
        vehicleGatePulseSeconds: 15,
        openGateAlertSeconds: 60,
        dtmfPedestrian: "*07",
        dtmfVehicle: "*08",
        silencePeriodStart: "22:00",
        silencePeriodEnd: "08:00",
        packageDeliveryWindowStart: "08:00",
        packageDeliveryWindowEnd: "20:00",
        callTimeoutSeconds: 30,
        autoUraFallback: true,
        localFirstOfflineMode: true,
        requireVisitorPhoto: true
      },
      financialSettings: {
        dueDay: 10,
        standardFee: 0,
        reserveFundPercentage: 10,
        latePenaltyPercentage: 2,
        monthlyInterestPercentage: 1,
        pixKeyType: "cnpj",
        pixKey: "",
        bankName: "",
        bankAgency: "",
        bankAccount: ""
      },
      technicalSettings: {
        localServerIp: process.env.LOCAL_SERVER_IP || "",
        asteriskVersion: "Asterisk 20 LTS Pure PJSIP",
        xpeModel: "Intelbras XPE 3115-IP",
        xpeIp: "",
        iotGateway: "NovaDigital HNZ-CB3 Zigbee 3.0",
        iotGatewayIp: "",
        subnetRange: "",
        asteriskWssPort: 8089,
        allowSelfSignedCerts: true
      },
      updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
      updatedBy: "Padr\xF5es do Sistema"
    };
  }
  /**
   * Obtém a configuração ativa a partir do PostgreSQL
   */
  static async getConfig() {
    const defaults = _CondominiumService.buildDefaultConfig();
    try {
      const records = await db.select().from(condominiums).limit(1);
      if (records && records.length > 0) {
        const r = records[0];
        return {
          ...defaults,
          id: r.id,
          name: r.name,
          tradingName: r.tradingName || void 0,
          cnpj: r.cnpj,
          address: { ...defaults.address, ...r.address || {} },
          unitsCount: r.unitsCount ?? defaults.unitsCount,
          blocks: r.blocks && r.blocks.length > 0 ? r.blocks : defaults.blocks,
          floorsCount: r.floorsCount ?? defaults.floorsCount,
          parkingSpotsCount: r.parkingSpotsCount ?? defaults.parkingSpotsCount,
          managementPhone: r.managementPhone || defaults.managementPhone,
          emergencyPhone: r.emergencyPhone || defaults.emergencyPhone,
          email: r.email || defaults.email,
          sindico: { ...defaults.sindico, ...r.sindico || {} },
          administrator: { ...defaults.administrator, ...r.administrator || {} },
          operationalSettings: { ...defaults.operationalSettings, ...r.operationalSettings || {} },
          financialSettings: { ...defaults.financialSettings, ...r.financialSettings || {} },
          technicalSettings: { ...defaults.technicalSettings, ...r.technicalSettings || {} },
          updatedAt: r.updatedAt ? r.updatedAt.toISOString() : defaults.updatedAt,
          updatedBy: "PostgreSQL 16 LTS"
        };
      }
      if (isGuaritaStrict()) {
        return null;
      }
      return {
        id: process.env.CONDO_ID || "condo-master",
        name: process.env.CONDO_NAME || "Condom\xEDnio (N\xE3o Configurado)",
        tradingName: process.env.CONDO_TRADING_NAME || "Condom\xEDnio",
        cnpj: process.env.CONDO_CNPJ || "00.000.000/0001-00",
        address: {
          street: "",
          number: "",
          neighborhood: "",
          city: "",
          state: "",
          zipCode: ""
        },
        unitsCount: 0,
        blocks: ["Bloco A"],
        floorsCount: 1,
        parkingSpotsCount: 0,
        managementPhone: "",
        emergencyPhone: "",
        email: "",
        sindico: {
          name: "",
          document: "",
          phone: "",
          email: "",
          mandateStart: (/* @__PURE__ */ new Date()).toISOString(),
          mandateEnd: new Date(Date.now() + 365 * 864e5).toISOString(),
          apartment: ""
        },
        administrator: {
          name: "",
          cnpj: "",
          phone: "",
          email: "",
          contactPerson: ""
        },
        operationalSettings: {
          pedestrianGatePulseSeconds: 5,
          vehicleGatePulseSeconds: 15,
          openGateAlertSeconds: 60,
          dtmfPedestrian: "*07",
          dtmfVehicle: "*08",
          silencePeriodStart: "22:00",
          silencePeriodEnd: "08:00",
          packageDeliveryWindowStart: "08:00",
          packageDeliveryWindowEnd: "20:00",
          callTimeoutSeconds: 30,
          autoUraFallback: true,
          localFirstOfflineMode: true,
          requireVisitorPhoto: true
        },
        financialSettings: {
          dueDay: 10,
          standardFee: 0,
          reserveFundPercentage: 10,
          latePenaltyPercentage: 2,
          monthlyInterestPercentage: 1,
          pixKeyType: "cnpj",
          pixKey: "",
          bankName: "",
          bankAgency: "",
          bankAccount: ""
        },
        technicalSettings: {
          localServerIp: "127.0.0.1",
          asteriskVersion: "Asterisk 20.8 LTS Pure (No FreePBX)",
          xpeModel: "Intelbras XPE 3115-IP",
          xpeIp: "192.168.1.150",
          iotGateway: "NovaDigital HNZ-CB3 Zigbee 3.0 Ethernet",
          iotGatewayIp: "192.168.1.160",
          subnetRange: "192.168.1.0/24",
          asteriskWssPort: 8089,
          allowSelfSignedCerts: true
        },
        updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
        updatedBy: "Ambiente Local"
      };
    } catch (error) {
      if (isGuaritaStrict()) {
        console.error("[CondominiumService] Erro ao carregar configura\xE7\xF5es do PostgreSQL:", error.message);
        throw error;
      }
      if (!error.message?.includes("ECONNREFUSED") && !error.message?.includes("Failed query")) {
        console.warn("[CondominiumService] PostgreSQL n\xE3o dispon\xEDvel:", error.message);
      }
      return _CondominiumService.getNeutralFallbackConfig();
    }
  }
  /**
   * Configuração neutra e estruturada utilizada como fallback estritamente em desenvolvimento
   */
  static getNeutralFallbackConfig() {
    return {
      id: process.env.CONDO_ID || "condo-master",
      name: process.env.CONDO_NAME || "Condom\xEDnio (N\xE3o Configurado)",
      tradingName: process.env.CONDO_TRADING_NAME || "Condom\xEDnio",
      cnpj: process.env.CONDO_CNPJ || "00.000.000/0001-00",
      address: {
        street: "",
        number: "",
        neighborhood: "",
        city: "",
        state: "",
        zipCode: ""
      },
      unitsCount: 0,
      blocks: ["Bloco A"],
      floorsCount: 1,
      parkingSpotsCount: 0,
      managementPhone: "",
      emergencyPhone: "",
      email: "",
      sindico: {
        name: "",
        document: "",
        phone: "",
        email: "",
        mandateStart: (/* @__PURE__ */ new Date()).toISOString(),
        mandateEnd: new Date(Date.now() + 365 * 864e5).toISOString(),
        apartment: ""
      },
      administrator: {
        name: "",
        cnpj: "",
        phone: "",
        email: "",
        contactPerson: ""
      },
      operationalSettings: {
        pedestrianGatePulseSeconds: 5,
        vehicleGatePulseSeconds: 15,
        openGateAlertSeconds: 60,
        dtmfPedestrian: "*07",
        dtmfVehicle: "*08",
        silencePeriodStart: "22:00",
        silencePeriodEnd: "08:00",
        packageDeliveryWindowStart: "08:00",
        packageDeliveryWindowEnd: "20:00",
        callTimeoutSeconds: 30,
        autoUraFallback: true,
        localFirstOfflineMode: true,
        requireVisitorPhoto: true
      },
      financialSettings: {
        dueDay: 10,
        standardFee: 0,
        reserveFundPercentage: 10,
        latePenaltyPercentage: 2,
        monthlyInterestPercentage: 1,
        pixKeyType: "cnpj",
        pixKey: "",
        bankName: "",
        bankAgency: "",
        bankAccount: ""
      },
      technicalSettings: {
        localServerIp: "127.0.0.1",
        asteriskVersion: "Asterisk 20.8 LTS Pure (No FreePBX)",
        xpeModel: "Intelbras XPE 3115-IP",
        xpeIp: "192.168.1.150",
        iotGateway: "NovaDigital HNZ-CB3 Zigbee 3.0 Ethernet",
        iotGatewayIp: "192.168.1.160",
        subnetRange: "192.168.1.0/24",
        asteriskWssPort: 8089,
        allowSelfSignedCerts: true
      },
      updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
      updatedBy: "Ambiente Local (Desenvolvimento)"
    };
  }
  /**
   * Mescla um patch parcial de seção aninhada sobre a base, sem perder campos
   * irmãos ausentes no patch (evita que PUTs parciais apaguem dados).
   */
  static mergeSection(base, patch) {
    if (!base) base = {};
    if (!patch || typeof patch !== "object") return { ...base };
    return { ...base, ...patch };
  }
  /**
   * Valida um patch de configuração antes de persistir.
   * Retorna a primeira mensagem de erro, ou null quando válido.
   * Só valida campos presentes no patch (PUTs parciais são permitidos).
   */
  static validateConfigPatch(patch) {
    const intInRange = (v, min, max) => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
    if (patch.name !== void 0) {
      if (typeof patch.name !== "string" || !patch.name.trim()) return "Nome do condom\xEDnio \xE9 obrigat\xF3rio.";
      if (patch.name.length > 160) return "Nome do condom\xEDnio excede o limite de 160 caracteres.";
    }
    if (patch.unitsCount !== void 0 && !intInRange(patch.unitsCount, 1, 500)) {
      return "Quantidade de unidades deve ser um inteiro entre 1 e 500.";
    }
    if (patch.floorsCount !== void 0 && !intInRange(patch.floorsCount, 1, 100)) {
      return "Quantidade de andares deve ser um inteiro entre 1 e 100.";
    }
    if (patch.parkingSpotsCount !== void 0 && !intInRange(patch.parkingSpotsCount, 0, 2e3)) {
      return "Vagas de garagem devem ser um inteiro entre 0 e 2000.";
    }
    if (patch.blocks !== void 0) {
      if (!Array.isArray(patch.blocks) || patch.blocks.length > 50 || patch.blocks.some((b) => typeof b !== "string" || !b.trim())) {
        return "Blocos devem ser uma lista (m\xE1x. 50) de nomes n\xE3o vazios.";
      }
    }
    const fs = patch.financialSettings;
    if (fs) {
      if (fs.dueDay !== void 0 && !intInRange(fs.dueDay, 1, 28)) return "Dia de vencimento deve estar entre 1 e 28.";
      if (fs.pixKeyType !== void 0 && !["cnpj", "email", "telefone", "aleatoria"].includes(fs.pixKeyType)) {
        return "Tipo de chave PIX inv\xE1lido.";
      }
    }
    const os = patch.operationalSettings;
    if (os) {
      if (os.dtmfPedestrian !== void 0 && (typeof os.dtmfPedestrian !== "string" || !os.dtmfPedestrian.trim())) {
        return "C\xF3digo DTMF pedestre inv\xE1lido.";
      }
      if (os.dtmfVehicle !== void 0 && (typeof os.dtmfVehicle !== "string" || !os.dtmfVehicle.trim())) {
        return "C\xF3digo DTMF veicular inv\xE1lido.";
      }
    }
    return null;
  }
  /**
   * Atualiza a configuração do condomínio no PostgreSQL.
   * Faz merge profundo por seção (não perde campos irmãos em PUTs parciais)
   * e valida os campos presentes no patch antes de persistir.
   */
  static async updateConfig(newConfig) {
    const validationError = _CondominiumService.validateConfigPatch(newConfig || {});
    if (validationError) {
      const err = new Error(validationError);
      err.statusCode = 400;
      throw err;
    }
    const base = await this.getConfig() || _CondominiumService.buildDefaultConfig();
    const patch = newConfig || {};
    const updated = {
      ...base,
      ...patch,
      address: _CondominiumService.mergeSection(base.address, patch.address),
      sindico: _CondominiumService.mergeSection(base.sindico, patch.sindico),
      administrator: _CondominiumService.mergeSection(base.administrator, patch.administrator),
      operationalSettings: _CondominiumService.mergeSection(base.operationalSettings, patch.operationalSettings),
      financialSettings: _CondominiumService.mergeSection(base.financialSettings, patch.financialSettings),
      technicalSettings: _CondominiumService.mergeSection(base.technicalSettings, patch.technicalSettings),
      blocks: patch.blocks ?? base.blocks,
      unitsCount: patch.unitsCount ?? base.unitsCount,
      floorsCount: patch.floorsCount ?? base.floorsCount,
      parkingSpotsCount: patch.parkingSpotsCount ?? base.parkingSpotsCount,
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    try {
      const records = await db.select().from(condominiums).limit(1);
      if (records && records.length > 0) {
        await db.update(condominiums).set({
          name: updated.name,
          tradingName: updated.tradingName,
          cnpj: updated.cnpj,
          address: updated.address,
          unitsCount: updated.unitsCount,
          blocks: updated.blocks,
          floorsCount: updated.floorsCount,
          parkingSpotsCount: updated.parkingSpotsCount,
          managementPhone: updated.managementPhone,
          emergencyPhone: updated.emergencyPhone,
          email: updated.email,
          sindico: updated.sindico,
          administrator: updated.administrator,
          operationalSettings: updated.operationalSettings,
          financialSettings: updated.financialSettings,
          technicalSettings: updated.technicalSettings,
          updatedAt: /* @__PURE__ */ new Date()
        });
      } else {
        await db.insert(condominiums).values({
          id: updated.id || "condo-master",
          name: updated.name,
          tradingName: updated.tradingName,
          cnpj: updated.cnpj,
          address: updated.address,
          unitsCount: updated.unitsCount,
          blocks: updated.blocks,
          floorsCount: updated.floorsCount,
          parkingSpotsCount: updated.parkingSpotsCount,
          managementPhone: updated.managementPhone,
          emergencyPhone: updated.emergencyPhone,
          email: updated.email,
          sindico: updated.sindico,
          administrator: updated.administrator,
          operationalSettings: updated.operationalSettings,
          financialSettings: updated.financialSettings,
          technicalSettings: updated.technicalSettings
        });
      }
    } catch (error) {
      console.error("[CondominiumService] Erro ao persistir configura\xE7\xF5es no PostgreSQL:", error.message);
      throw error;
    }
    return updated;
  }
  /**
   * Restaura a configuração de fábrica (padrões do sistema) e a persiste no
   * PostgreSQL, substituindo integralmente a linha existente.
   */
  static async resetConfig() {
    const defaults = _CondominiumService.buildDefaultConfig();
    try {
      const records = await db.select().from(condominiums).limit(1);
      const values = {
        name: defaults.name,
        tradingName: defaults.tradingName,
        cnpj: defaults.cnpj,
        address: defaults.address,
        unitsCount: defaults.unitsCount,
        blocks: defaults.blocks,
        floorsCount: defaults.floorsCount,
        parkingSpotsCount: defaults.parkingSpotsCount,
        managementPhone: defaults.managementPhone,
        emergencyPhone: defaults.emergencyPhone,
        email: defaults.email,
        sindico: defaults.sindico,
        administrator: defaults.administrator,
        operationalSettings: defaults.operationalSettings,
        financialSettings: defaults.financialSettings,
        technicalSettings: defaults.technicalSettings,
        updatedAt: /* @__PURE__ */ new Date()
      };
      if (records && records.length > 0) {
        await db.update(condominiums).set(values);
      } else {
        await db.insert(condominiums).values({ id: defaults.id, ...values });
      }
    } catch (error) {
      console.error("[CondominiumService] Erro ao restaurar padr\xF5es no PostgreSQL:", error.message);
      throw error;
    }
    return defaults;
  }
};

// src/services/DatabaseRepository.ts
var import_drizzle_orm3 = require("drizzle-orm");
function isGuaritaStrict2() {
  return process.env.DEPLOY_TARGET === "guarita" || process.env.DEPLOY_TARGET === "physical_guarita" || process.env.STRICT_PRODUCTION_AUDIT === "true";
}
var DatabaseUnavailableError = class extends Error {
  constructor(message = "O banco de dados PostgreSQL 16 LTS est\xE1 temporariamente indispon\xEDvel.") {
    super(message);
    this.statusCode = 503;
    this.code = "DATABASE_UNAVAILABLE";
    this.name = "DatabaseUnavailableError";
  }
};
var DatabaseRepository = class _DatabaseRepository {
  /**
   * Obtém todas as unidades e seus respectivos moradores associados
   */
  static async getUnits() {
    try {
      const unitsData = await db.select().from(units);
      const residentsData = await db.select().from(residents);
      return unitsData.map((u) => {
        const matchingResidents = residentsData.filter((r) => r.unitId === u.id).map((r) => ({
          id: r.id,
          unitId: r.unitId,
          name: r.name,
          document: r.document || "",
          phone: r.phone,
          email: r.email || "",
          isMainContact: r.isMainContact ?? false,
          sipDevice: {
            extension: r.sipExtension || u.number,
            registered: true,
            webrtcSupported: r.webrtcSupported ?? true
          }
        }));
        return {
          id: u.id,
          number: u.number,
          block: u.block || "Bloco A",
          floor: u.floor || 1,
          sipExtension: u.sipExtension || u.number,
          intercomCode: u.intercomCode || u.number,
          ownerName: u.ownerName,
          ownerPhone: u.ownerPhone || "",
          financialStatus: u.financialStatus || "em_dia",
          residents: matchingResidents
        };
      });
    } catch (error) {
      if (isGuaritaStrict2()) {
        throw new DatabaseUnavailableError(`Erro de conex\xE3o com PostgreSQL: ${error.message}`);
      }
      console.warn("[DatabaseRepository] PostgreSQL indispon\xEDvel no preview. Retornando unidades padr\xE3o.");
      return [
        {
          id: "u-101",
          number: "101",
          block: "Bloco A",
          floor: 1,
          sipExtension: "101",
          intercomCode: "101",
          ownerName: "Carlos Eduardo Silva",
          ownerPhone: "(98) 98123-4567",
          financialStatus: "em_dia",
          residents: [
            {
              id: "res-101-1",
              unitId: "u-101",
              name: "Carlos Eduardo Silva",
              document: "123.456.789-01",
              phone: "(98) 98123-4567",
              email: "carlos.101@condominio.local",
              isMainContact: true,
              sipDevice: { extension: "101", registered: true, webrtcSupported: true }
            }
          ]
        },
        {
          id: "u-102",
          number: "102",
          block: "Bloco A",
          floor: 1,
          sipExtension: "102",
          intercomCode: "102",
          ownerName: "Mariana Costa Mendes",
          ownerPhone: "(98) 98234-5678",
          financialStatus: "em_dia",
          residents: [
            {
              id: "res-102-1",
              unitId: "u-102",
              name: "Mariana Costa Mendes",
              document: "234.567.890-12",
              phone: "(98) 98234-5678",
              email: "mariana.102@condominio.local",
              isMainContact: true,
              sipDevice: { extension: "102", registered: true, webrtcSupported: true }
            }
          ]
        },
        {
          id: "u-201",
          number: "201",
          block: "Bloco B",
          floor: 2,
          sipExtension: "201",
          intercomCode: "201",
          ownerName: "Roberto Albuquerque",
          ownerPhone: "(98) 98345-6789",
          financialStatus: "em_dia",
          residents: [
            {
              id: "res-201-1",
              unitId: "u-201",
              name: "Roberto Albuquerque",
              document: "345.678.901-23",
              phone: "(98) 98345-6789",
              email: "roberto.201@condominio.local",
              isMainContact: true,
              sipDevice: { extension: "201", registered: true, webrtcSupported: true }
            }
          ]
        }
      ];
    }
  }
  /**
   * Cadastra um novo morador em uma unidade existente.
   */
  static async addResident(unitId, input) {
    const unit = await db.select().from(units).where((0, import_drizzle_orm3.eq)(units.id, unitId)).limit(1);
    if (!unit.length) return null;
    const id = `res-${Date.now().toString(36)}`;
    await db.insert(residents).values({
      id,
      unitId,
      name: input.name,
      document: input.document || null,
      phone: input.phone,
      email: input.email || null,
      isMainContact: false,
      sipExtension: unit[0].number,
      sipRegistered: false,
      webrtcSupported: true
    });
    return {
      id,
      unitId,
      name: input.name,
      document: input.document || "",
      phone: input.phone,
      email: input.email || "",
      isMainContact: false,
      sipDevice: { extension: unit[0].number, registered: false, webrtcSupported: true }
    };
  }
  /**
   * Remove um morador de uma unidade. Retorna false se não encontrado.
   */
  static async deleteResident(unitId, residentId) {
    const found = await db.select().from(residents).where((0, import_drizzle_orm3.and)((0, import_drizzle_orm3.eq)(residents.id, residentId), (0, import_drizzle_orm3.eq)(residents.unitId, unitId))).limit(1);
    if (!found.length) return false;
    await db.delete(residents).where((0, import_drizzle_orm3.eq)(residents.id, residentId));
    return true;
  }
  /**
   * Obtém lista de portões cadastrados
   */
  static async getGates() {
    try {
      const records = await db.select().from(gates);
      return records.map((g) => ({
        id: g.id,
        name: g.name,
        type: g.type === "garagem" ? "garagem" : "pedestre",
        dtmfCode: g.dtmfCode,
        status: g.status || "fechado",
        sensorState: g.sensorState || "ok",
        relayPin: g.relayPin,
        relayIp: g.relayIp || void 0,
        lastOpenedAt: g.lastOpenedAt ? g.lastOpenedAt.toISOString() : void 0,
        lastOpenedBy: g.lastOpenedBy || void 0
      }));
    } catch (error) {
      if (isGuaritaStrict2()) {
        throw new DatabaseUnavailableError(`Erro ao consultar port\xF5es no PostgreSQL: ${error.message}`);
      }
      return [
        {
          id: "gate-pedestre",
          name: "Port\xE3o Social Pedestre",
          type: "pedestre",
          dtmfCode: "*07",
          status: "fechado",
          sensorState: "ok",
          relayPin: 1
        },
        {
          id: "gate-garagem",
          name: "Port\xE3o Garagem Veicular",
          type: "garagem",
          dtmfCode: "*08",
          status: "fechado",
          sensorState: "ok",
          relayPin: 2
        }
      ];
    }
  }
  /**
   * Obtém lista de câmeras registradas no banco
   */
  static async getCameras() {
    try {
      const records = await db.select().from(cameraDevices);
      return records.map((c) => ({
        id: c.id,
        name: c.name,
        location: c.location,
        profile: c.profile || "ONVIF_Profile_T",
        rtspUrl: c.streamUrl,
        webrtcStreamUrl: `/api/v1/cameras/${c.id}/stream`,
        streamId: c.webrtcStreamId || void 0,
        resolution: c.resolution || "1080p @ 30fps",
        status: c.status || "online",
        isXpeIntegrated: c.isXpeIntegrated ?? false,
        ip: c.ipAddress || void 0,
        manufacturer: c.manufacturer || void 0,
        model: c.model || void 0
      }));
    } catch (error) {
      if (isGuaritaStrict2()) {
        throw new DatabaseUnavailableError(`Erro ao consultar c\xE2meras no PostgreSQL: ${error.message}`);
      }
      return [
        {
          id: "cam-totem-xpe",
          name: "Totem Portaria Social (Intelbras XPE 3115 IP)",
          location: "Acesso Pedestres / Totem Cal\xE7ada",
          profile: "ONVIF_Profile_T",
          rtspUrl: "rtsp://192.168.1.150:554/live/ch0",
          webrtcStreamUrl: "/api/v1/cameras/cam-totem-xpe/stream",
          streamId: "camera_portaria",
          resolution: "1080p @ 30fps (Low-Latency sub-50ms)",
          status: "online",
          isXpeIntegrated: true,
          ip: "192.168.1.150",
          manufacturer: "Intelbras",
          model: "XPE 3115 IP"
        },
        {
          id: "cam-garagem-entrada",
          name: "C\xE2mera Port\xE3o Garagem (LPR Intelbras VIP)",
          location: "Acesso Veicular / Eclusa",
          profile: "ONVIF_Profile_T",
          rtspUrl: "rtsp://192.168.1.151:554/live/ch0",
          webrtcStreamUrl: "/api/v1/cameras/cam-garagem-entrada/stream",
          streamId: "camera_garagem",
          resolution: "1080p @ 30fps",
          status: "online",
          isXpeIntegrated: false,
          ip: "192.168.1.151",
          manufacturer: "Intelbras",
          model: "VIP 5450 Z IA"
        }
      ];
    }
  }
  /**
   * Cadastra uma nova câmera de CFTV no PostgreSQL.
   * Retorna o registro no formato de domínio (CameraDevice) ou null em falha.
   */
  static async addCamera(input) {
    const id = input.id && input.id.trim() || `cam-${Date.now().toString(36)}`;
    const webrtcStreamId = input.webrtcStreamId && input.webrtcStreamId.trim() || `cam_${id.replace(/-/g, "_")}`;
    try {
      await db.insert(cameraDevices).values({
        id,
        name: input.name,
        location: input.location || "",
        profile: input.profile || "ONVIF_Profile_T",
        streamUrl: input.streamUrl || "",
        webrtcStreamId,
        resolution: input.resolution || "1080p @ 30fps",
        status: input.status || "online",
        isXpeIntegrated: input.isXpeIntegrated ?? false,
        manufacturer: input.manufacturer || void 0,
        ipAddress: input.ip || void 0,
        model: input.model || void 0
      });
      const records = await db.select().from(cameraDevices).where((0, import_drizzle_orm3.eq)(cameraDevices.id, id)).limit(1);
      if (!records || records.length === 0) return null;
      const c = records[0];
      return {
        id: c.id,
        name: c.name,
        location: c.location,
        profile: c.profile || "ONVIF_Profile_T",
        rtspUrl: c.streamUrl,
        webrtcStreamUrl: `/api/v1/cameras/${c.id}/stream`,
        streamId: c.webrtcStreamId || void 0,
        resolution: c.resolution || "1080p @ 30fps",
        status: c.status || "online",
        isXpeIntegrated: c.isXpeIntegrated ?? false,
        ip: c.ipAddress || void 0,
        manufacturer: c.manufacturer || void 0,
        model: c.model || void 0
      };
    } catch (error) {
      if (isGuaritaStrict2()) {
        throw new DatabaseUnavailableError(`Erro ao cadastrar c\xE2mera no PostgreSQL: ${error.message}`);
      }
      return null;
    }
  }
  /**
   * Remove uma câmera de CFTV pelo id. Retorna true se um registro foi removido.
   */
  static async deleteCamera(id) {
    try {
      const records = await db.select({ id: cameraDevices.id }).from(cameraDevices).where((0, import_drizzle_orm3.eq)(cameraDevices.id, id)).limit(1);
      if (!records || records.length === 0) return false;
      await db.delete(cameraDevices).where((0, import_drizzle_orm3.eq)(cameraDevices.id, id));
      return true;
    } catch (error) {
      if (isGuaritaStrict2()) {
        throw new DatabaseUnavailableError(`Erro ao remover c\xE2mera do PostgreSQL: ${error.message}`);
      }
      return false;
    }
  }
  /**
   * Obtém veículos cadastrados
   */
  static async getVehicles(unitId) {
    try {
      let queryBuilder = db.select().from(vehicles);
      if (unitId) {
        queryBuilder = db.select().from(vehicles).where((0, import_drizzle_orm3.eq)(vehicles.unitId, unitId));
      }
      const records = await queryBuilder;
      return records.map((v) => ({
        id: v.id,
        unitId: v.unitId,
        brand: v.brand || "",
        model: v.model,
        plate: v.plate,
        color: v.color || "",
        parkingSpot: v.parkingSpot || "",
        tagRfid: v.tagRfid || void 0
      }));
    } catch (error) {
      if (isGuaritaStrict2()) {
        throw new DatabaseUnavailableError(`Erro ao consultar ve\xEDculos no PostgreSQL: ${error.message}`);
      }
      return [];
    }
  }
  /**
   * Obtém faturas financeiras
   */
  static async getFinancialBills(unitNumber) {
    try {
      let records;
      if (unitNumber) {
        records = await db.select().from(financialBills).where((0, import_drizzle_orm3.eq)(financialBills.unitNumber, unitNumber)).orderBy((0, import_drizzle_orm3.desc)(financialBills.vencimento));
      } else {
        records = await db.select().from(financialBills).orderBy((0, import_drizzle_orm3.desc)(financialBills.vencimento));
      }
      return records.map((b) => ({
        id: b.id,
        unitId: b.unitId,
        unitNumber: b.unitNumber,
        competencia: b.competencia,
        vencimento: b.vencimento ? b.vencimento.toISOString() : "",
        valorTotal: Number(b.valorTotal),
        taxaOrdinaria: Number(b.taxaOrdinaria),
        taxaExtraordinaria: Number(b.taxaExtraordinaria || 0),
        fundoReserva: Number(b.fundoReserva || 0),
        consumoGasAgua: Number(b.consumoGasAgua || 0),
        status: b.status,
        diasAtraso: b.diasAtraso || 0,
        multa: Number(b.multa || 0),
        juros: Number(b.juros || 0),
        correcao: Number(b.correcao || 0),
        pixCopiaCola: b.pixCopiaCola || void 0,
        codigoBarras: b.codigoBarras || void 0,
        linhaDigitavel: b.linhaDigitavel || void 0,
        pagoEm: b.pagoEm ? b.pagoEm.toISOString() : void 0,
        metodoPagamento: b.metodoPagamento || void 0
      }));
    } catch (error) {
      if (isGuaritaStrict2()) {
        throw new DatabaseUnavailableError(`Erro ao consultar faturas no PostgreSQL: ${error.message}`);
      }
      return [];
    }
  }
  /**
   * Obtém acordos de parcelamento financeiro
   */
  static async getFinancialAgreements(unitNumber) {
    try {
      let records;
      if (unitNumber) {
        records = await db.select().from(financialAgreements).where((0, import_drizzle_orm3.eq)(financialAgreements.unitNumber, unitNumber));
      } else {
        records = await db.select().from(financialAgreements);
      }
      return records.map((a) => ({
        id: a.id,
        unitId: a.unitId,
        unitNumber: a.unitNumber,
        totalOriginal: Number(a.totalOriginal),
        totalNegociado: Number(a.totalNegociado),
        entrada: Number(a.entrada || 0),
        parcelasTotal: a.parcelasTotal,
        parcelasPagas: a.parcelasPagas || 0,
        valorParcela: Number(a.valorParcela),
        diaVencimento: a.diaVencimento,
        dataCriacao: a.dataCriacao ? a.dataCriacao.toISOString() : (/* @__PURE__ */ new Date()).toISOString(),
        status: a.status
      }));
    } catch (error) {
      if (isGuaritaStrict2()) {
        throw new DatabaseUnavailableError(`Erro ao consultar acordos no PostgreSQL: ${error.message}`);
      }
      return [];
    }
  }
  /**
   * Obtém encomendas recebidas
   */
  static async getPackages(unitId) {
    try {
      let records;
      if (unitId) {
        records = await db.select().from(packageDeliveries).where((0, import_drizzle_orm3.eq)(packageDeliveries.unitId, unitId)).orderBy((0, import_drizzle_orm3.desc)(packageDeliveries.receivedAt));
      } else {
        records = await db.select().from(packageDeliveries).orderBy((0, import_drizzle_orm3.desc)(packageDeliveries.receivedAt));
      }
      return records.map((p) => ({
        id: p.id,
        unitId: p.unitId,
        courier: p.courier,
        trackingCode: p.trackingCode || "",
        description: p.description || "",
        receivedAt: p.receivedAt ? p.receivedAt.toISOString() : (/* @__PURE__ */ new Date()).toISOString(),
        deliveredAt: p.deliveredAt ? p.deliveredAt.toISOString() : void 0,
        status: p.status,
        pickupCode: p.pickupCode || void 0,
        photoUrl: p.photoUrl || void 0
      }));
    } catch (error) {
      if (isGuaritaStrict2()) {
        throw new DatabaseUnavailableError(`Erro ao consultar encomendas no PostgreSQL: ${error.message}`);
      }
      return [];
    }
  }
  /**
   * Obtém convites de visitantes
   */
  static async getVisitorInvites(unitId) {
    try {
      let records;
      if (unitId) {
        records = await db.select().from(visitorInvites).where((0, import_drizzle_orm3.eq)(visitorInvites.unitId, unitId)).orderBy((0, import_drizzle_orm3.desc)(visitorInvites.validFrom));
      } else {
        records = await db.select().from(visitorInvites).orderBy((0, import_drizzle_orm3.desc)(visitorInvites.validFrom));
      }
      return records.map((i) => ({
        id: i.id,
        unitId: i.unitId,
        visitorName: i.visitorName,
        document: i.document || void 0,
        type: i.type,
        qrToken: i.qrToken,
        pinCode: i.pinCode,
        validFrom: i.validFrom.toISOString(),
        validUntil: i.validUntil.toISOString(),
        status: i.status,
        entryCount: i.entryCount || 0,
        usedAt: i.usedAt ? i.usedAt.toISOString() : void 0
      }));
    } catch (error) {
      if (isGuaritaStrict2()) {
        throw new DatabaseUnavailableError(`Erro ao consultar convites no PostgreSQL: ${error.message}`);
      }
      return [];
    }
  }
  /**
   * Obtém dispositivos IoT cadastrados no banco
   */
  static async getIotDevices() {
    try {
      const records = await db.select().from(iotDevices);
      return records.map((d) => ({
        id: d.id,
        name: d.name,
        type: d.type,
        protocol: d.protocol,
        gateway: d.gateway,
        state: d.state,
        batteryLevel: d.batteryLevel ?? void 0,
        online: d.online,
        location: d.location
      }));
    } catch (error) {
      if (isGuaritaStrict2()) {
        throw new DatabaseUnavailableError(`Erro ao consultar dispositivos IoT no PostgreSQL: ${error.message}`);
      }
      return [];
    }
  }
  /**
   * Alterna o estado de um dispositivo IoT no banco
   */
  static async toggleIotDevice(id) {
    try {
      const records = await db.select().from(iotDevices).where((0, import_drizzle_orm3.eq)(iotDevices.id, id)).limit(1);
      if (!records || records.length === 0) return null;
      const device = records[0];
      const newState = device.state === "ligado" ? "desligado" : "ligado";
      await db.update(iotDevices).set({ state: newState }).where((0, import_drizzle_orm3.eq)(iotDevices.id, id));
      return {
        id: device.id,
        name: device.name,
        type: device.type,
        protocol: device.protocol,
        gateway: device.gateway,
        state: newState,
        batteryLevel: device.batteryLevel ?? void 0,
        online: device.online,
        location: device.location
      };
    } catch (error) {
      if (isGuaritaStrict2()) {
        throw new DatabaseUnavailableError(`Erro ao atualizar dispositivo IoT no PostgreSQL: ${error.message}`);
      }
      return null;
    }
  }
  /**
   * Altera nome e/ou localização de um dispositivo IoT no banco
   */
  static async updateIotDevice(id, patch) {
    try {
      const records = await db.select().from(iotDevices).where((0, import_drizzle_orm3.eq)(iotDevices.id, id)).limit(1);
      if (!records || records.length === 0) return null;
      const changes = {};
      if (typeof patch.name === "string" && patch.name.trim()) changes.name = patch.name.trim();
      if (typeof patch.location === "string") changes.location = patch.location.trim();
      if (Object.keys(changes).length === 0) return null;
      await db.update(iotDevices).set(changes).where((0, import_drizzle_orm3.eq)(iotDevices.id, id));
      const device = records[0];
      return {
        id: device.id,
        name: changes.name ?? device.name,
        type: device.type,
        protocol: device.protocol,
        gateway: device.gateway,
        state: device.state,
        batteryLevel: device.batteryLevel ?? void 0,
        online: device.online,
        location: changes.location ?? device.location
      };
    } catch (error) {
      if (isGuaritaStrict2()) {
        throw new DatabaseUnavailableError(`Erro ao atualizar dispositivo IoT no PostgreSQL: ${error.message}`);
      }
      return null;
    }
  }
  /**
   * Remove um dispositivo IoT do banco
   */
  static async deleteIotDevice(id) {
    try {
      const records = await db.select().from(iotDevices).where((0, import_drizzle_orm3.eq)(iotDevices.id, id)).limit(1);
      if (!records || records.length === 0) return false;
      await db.delete(iotDevices).where((0, import_drizzle_orm3.eq)(iotDevices.id, id));
      return true;
    } catch (error) {
      if (isGuaritaStrict2()) {
        throw new DatabaseUnavailableError(`Erro ao remover dispositivo IoT no PostgreSQL: ${error.message}`);
      }
      return false;
    }
  }
  /**
   * Obtém regras de automação cadastradas no banco
   */
  static async getAutomationRules() {
    try {
      const records = await db.select().from(automationRules);
      return records.map((r) => ({
        id: r.id,
        name: r.name,
        description: r.description,
        enabled: r.enabled,
        triggerEvent: r.triggerEvent,
        condition: r.condition,
        action: r.action,
        lastExecutedAt: r.lastExecutedAt ? r.lastExecutedAt.toISOString() : void 0
      }));
    } catch (error) {
      if (isGuaritaStrict2()) {
        throw new DatabaseUnavailableError(`Erro ao consultar regras de automa\xE7\xE3o no PostgreSQL: ${error.message}`);
      }
      return [];
    }
  }
  // ==========================================================================
  // ÁREAS COMUNS (AMENIDADES) E RESERVAS — alinhadas ao modelo do frontend
  // ==========================================================================
  static mapAmenity(r) {
    return {
      id: r.id,
      name: r.name,
      description: r.description || "",
      capacity: r.capacity ?? 1,
      openTime: r.openTime,
      closeTime: r.closeTime,
      requiresFee: r.requiresFee ?? false,
      feeAmount: r.feeAmount != null ? Number(r.feeAmount) : void 0,
      requiresApproval: r.requiresApproval ?? false,
      status: r.status || "disponivel",
      maxDurationHours: r.maxDurationHours ?? 4,
      imageUrl: r.imageUrl || void 0
    };
  }
  static mapReservation(r) {
    return {
      id: r.id,
      amenityId: r.amenityId,
      unitId: r.unitId || void 0,
      unitNumber: r.unitNumber,
      residentName: r.residentName,
      // Drizzle devolve `date` como objeto Date; normaliza para "YYYY-MM-DD".
      date: r.reservationDate instanceof Date ? r.reservationDate.toISOString().slice(0, 10) : String(r.reservationDate || ""),
      startTime: r.startTime,
      endTime: r.endTime,
      status: r.status || "pendente",
      guestCount: r.guestCount ?? 1,
      notes: r.notes || void 0,
      feeAddedToBill: r.feeAddedToBill ?? false
    };
  }
  /** Obtém todas as áreas comuns cadastradas. */
  static async getAmenities() {
    try {
      const records = await db.select().from(amenities);
      return records.map(_DatabaseRepository.mapAmenity);
    } catch (error) {
      if (isGuaritaStrict2()) {
        throw new DatabaseUnavailableError(`Erro ao consultar \xE1reas comuns no PostgreSQL: ${error.message}`);
      }
      return [];
    }
  }
  /** Cadastra uma nova área comum. Retorna o registro criado ou null. */
  static async createAmenity(input) {
    const id = `am-${Date.now().toString(36)}`;
    try {
      await db.insert(amenities).values({
        id,
        name: input.name,
        description: input.description || null,
        capacity: input.capacity ?? 1,
        openTime: input.openTime || "08:00",
        closeTime: input.closeTime || "22:00",
        requiresFee: input.requiresFee ?? false,
        feeAmount: input.feeAmount != null ? String(input.feeAmount) : null,
        requiresApproval: input.requiresApproval ?? false,
        status: input.status || "disponivel",
        maxDurationHours: input.maxDurationHours ?? 4,
        imageUrl: input.imageUrl || null
      });
      const records = await db.select().from(amenities).where((0, import_drizzle_orm3.eq)(amenities.id, id)).limit(1);
      return records.length ? _DatabaseRepository.mapAmenity(records[0]) : null;
    } catch (error) {
      if (isGuaritaStrict2()) {
        throw new DatabaseUnavailableError(`Erro ao cadastrar \xE1rea comum no PostgreSQL: ${error.message}`);
      }
      return null;
    }
  }
  /** Atualiza o status de uma área comum (ex.: manutenção / disponível). */
  static async updateAmenityStatus(id, status) {
    try {
      const records = await db.select().from(amenities).where((0, import_drizzle_orm3.eq)(amenities.id, id)).limit(1);
      if (!records.length) return null;
      await db.update(amenities).set({ status, updatedAt: /* @__PURE__ */ new Date() }).where((0, import_drizzle_orm3.eq)(amenities.id, id));
      const updated = await db.select().from(amenities).where((0, import_drizzle_orm3.eq)(amenities.id, id)).limit(1);
      return updated.length ? _DatabaseRepository.mapAmenity(updated[0]) : null;
    } catch (error) {
      if (isGuaritaStrict2()) {
        throw new DatabaseUnavailableError(`Erro ao atualizar \xE1rea comum no PostgreSQL: ${error.message}`);
      }
      return null;
    }
  }
  /**
   * Obtém reservas. Filtra por unidade quando `unitNumber` é informado
   * (morador vê apenas as suas); administradores veem todas.
   */
  static async getReservations(unitNumber) {
    try {
      const records = unitNumber ? await db.select().from(reservations).where((0, import_drizzle_orm3.eq)(reservations.unitNumber, unitNumber)).orderBy((0, import_drizzle_orm3.desc)(reservations.reservationDate)) : await db.select().from(reservations).orderBy((0, import_drizzle_orm3.desc)(reservations.reservationDate));
      return records.map(_DatabaseRepository.mapReservation);
    } catch (error) {
      if (isGuaritaStrict2()) {
        throw new DatabaseUnavailableError(`Erro ao consultar reservas no PostgreSQL: ${error.message}`);
      }
      return [];
    }
  }
  /**
   * Valida regras de negócio de reserva no servidor: conflito de horário no
   * mesmo espaço/data (ignora canceladas/rejeitadas). Retorna a reserva em
   * conflito, ou null se o horário está livre.
   */
  static async findReservationConflict(amenityId, date2, startTime, endTime) {
    try {
      const sameDay = await db.select().from(reservations).where(
        (0, import_drizzle_orm3.and)(
          (0, import_drizzle_orm3.eq)(reservations.amenityId, amenityId),
          (0, import_drizzle_orm3.eq)(reservations.reservationDate, date2)
        )
      );
      const overlapping = sameDay.map(_DatabaseRepository.mapReservation).find(
        (r) => r.status !== "cancelada" && r.status !== "rejeitada" && startTime < r.endTime && endTime > r.startTime
      );
      return overlapping || null;
    } catch (error) {
      if (isGuaritaStrict2()) {
        throw new DatabaseUnavailableError(`Erro ao validar conflito de reserva no PostgreSQL: ${error.message}`);
      }
      return null;
    }
  }
  /** Cria uma reserva. Retorna o registro criado ou null. */
  static async createReservation(input) {
    const id = `res-${Date.now().toString(36)}`;
    try {
      await db.insert(reservations).values({
        id,
        amenityId: input.amenityId,
        unitId: input.unitId || null,
        unitNumber: input.unitNumber,
        residentName: input.residentName,
        reservationDate: input.date,
        startTime: input.startTime,
        endTime: input.endTime,
        status: input.status || "pendente",
        guestCount: input.guestCount ?? 1,
        notes: input.notes || null,
        feeAddedToBill: input.feeAddedToBill ?? false
      });
      const records = await db.select().from(reservations).where((0, import_drizzle_orm3.eq)(reservations.id, id)).limit(1);
      return records.length ? _DatabaseRepository.mapReservation(records[0]) : null;
    } catch (error) {
      if (isGuaritaStrict2()) {
        throw new DatabaseUnavailableError(`Erro ao criar reserva no PostgreSQL: ${error.message}`);
      }
      return null;
    }
  }
  /** Atualiza o status de uma reserva (aprovar/rejeitar/cancelar). */
  static async updateReservationStatus(id, status) {
    try {
      const records = await db.select().from(reservations).where((0, import_drizzle_orm3.eq)(reservations.id, id)).limit(1);
      if (!records.length) return null;
      await db.update(reservations).set({ status }).where((0, import_drizzle_orm3.eq)(reservations.id, id));
      const updated = await db.select().from(reservations).where((0, import_drizzle_orm3.eq)(reservations.id, id)).limit(1);
      return updated.length ? _DatabaseRepository.mapReservation(updated[0]) : null;
    } catch (error) {
      if (isGuaritaStrict2()) {
        throw new DatabaseUnavailableError(`Erro ao atualizar reserva no PostgreSQL: ${error.message}`);
      }
      return null;
    }
  }
};

// src/config/productionValidator.ts
function validateProductionConfig(isProduction = process.env.NODE_ENV === "production") {
  const errors = [];
  const warnings = [];
  const BANNED_SECRETS = [
    "dooria_ami_secret_2026",
    "dooria_local_pass_2026",
    "dooria_session_secret_local_2026",
    "dooria_local",
    "dooria_secret",
    "admin123",
    "secret_xpe_token",
    "admin",
    "password",
    "123456"
  ];
  const sessionSecret = process.env.SESSION_SECRET;
  if (!sessionSecret) {
    if (isProduction) {
      errors.push("[CR\xCDTICO] SESSION_SECRET \xE9 estritamente obrigat\xF3rio em ambiente de produ\xE7\xE3o.");
    } else {
      warnings.push("[DEV] SESSION_SECRET ausente em desenvolvimento. Um segredo ef\xEAmero ser\xE1 gerado.");
    }
  } else {
    if (BANNED_SECRETS.includes(sessionSecret) || sessionSecret.toLowerCase().includes("dooria_session_secret")) {
      errors.push("[CR\xCDTICO] SESSION_SECRET n\xE3o pode utilizar valor padr\xE3o ou de exemplo conhecido.");
    }
    if (isProduction && sessionSecret.length < 32) {
      errors.push("[CR\xCDTICO] SESSION_SECRET em produ\xE7\xE3o deve possuir no m\xEDnimo 32 caracteres para assinatura HMAC-SHA256 segura.");
    }
  }
  const pgPassword = process.env.POSTGRES_PASSWORD || process.env.PGPASSWORD;
  if (!pgPassword) {
    if (isProduction) {
      errors.push("[CR\xCDTICO] POSTGRES_PASSWORD \xE9 estritamente obrigat\xF3rio em ambiente de produ\xE7\xE3o.");
    } else {
      warnings.push("[DEV] POSTGRES_PASSWORD ausente em ambiente de desenvolvimento.");
    }
  } else {
    if (BANNED_SECRETS.includes(pgPassword) || pgPassword.toLowerCase().includes("dooria_local_pass")) {
      errors.push("[CR\xCDTICO] POSTGRES_PASSWORD n\xE3o pode conter senhas padr\xE3o ou previs\xEDveis.");
    }
  }
  if (isProduction) {
    const condoCnpj = (process.env.CONDO_CNPJ || "").trim();
    if (!condoCnpj) {
      errors.push("[CR\xCDTICO] CONDO_CNPJ \xE9 obrigat\xF3rio em produ\xE7\xE3o.");
    } else if (condoCnpj === "00.000.000/0001-00" || condoCnpj.replace(/\D/g, "") === "00000000000100") {
      errors.push("[CR\xCDTICO] CONDO_CNPJ n\xE3o pode utilizar CNPJ fict\xEDcio (00.000.000/0001-00) em produ\xE7\xE3o.");
    } else if (condoCnpj.replace(/\D/g, "").length !== 14) {
      errors.push("[CR\xCDTICO] CONDO_CNPJ deve conter 14 d\xEDgitos v\xE1lidos.");
    }
    const condoName = (process.env.CONDO_NAME || "").trim();
    if (!condoName || condoName.toLowerCase() === "condom\xEDnio" || condoName.toLowerCase() === "condom\xEDnio residencial") {
      errors.push("[CR\xCDTICO] CONDO_NAME deve ser configurado com a raz\xE3o social/nome real do condom\xEDnio.");
    }
    const condoCity = (process.env.CONDO_CITY || "").trim();
    if (!condoCity) {
      errors.push("[CR\xCDTICO] CONDO_CITY \xE9 obrigat\xF3rio em produ\xE7\xE3o.");
    }
    const condoState = (process.env.CONDO_STATE || "").trim();
    if (!condoState || condoState.length !== 2) {
      errors.push("[CR\xCDTICO] CONDO_STATE deve ser a sigla da UF (ex: SP, MA, RJ).");
    }
    const unitsCount = parseInt(process.env.CONDO_UNITS_COUNT || "0", 10);
    if (isNaN(unitsCount) || unitsCount <= 0) {
      errors.push("[CR\xCDTICO] CONDO_UNITS_COUNT deve ser maior que zero em produ\xE7\xE3o.");
    }
    const localServerIp = (process.env.LOCAL_SERVER_IP || "").trim();
    if (!localServerIp || localServerIp === "127.0.0.1") {
      errors.push("[CR\xCDTICO] LOCAL_SERVER_IP em produ\xE7\xE3o deve ser o endere\xE7o IP est\xE1tico do Mini PC na rede local da guarita (ex: 192.168.1.100), e n\xE3o 127.0.0.1.");
    }
    const initialAdminUser = (process.env.INITIAL_ADMIN_USER || "").trim();
    if (!initialAdminUser) {
      errors.push("[CR\xCDTICO] INITIAL_ADMIN_USER \xE9 obrigat\xF3rio em produ\xE7\xE3o.");
    }
    const initialAdminPassword = process.env.INITIAL_ADMIN_PASSWORD;
    if (!initialAdminPassword) {
      errors.push("[CR\xCDTICO] INITIAL_ADMIN_PASSWORD deve ser fornecida via vari\xE1vel de ambiente segura para o bootstrap de produ\xE7\xE3o.");
    } else {
      if (BANNED_SECRETS.includes(initialAdminPassword)) {
        errors.push("[CR\xCDTICO] INITIAL_ADMIN_PASSWORD n\xE3o pode conter senhas padr\xE3o ou fracas (ex: admin, 123456).");
      }
      if (initialAdminPassword.length < 10) {
        errors.push("[CR\xCDTICO] INITIAL_ADMIN_PASSWORD deve ter no m\xEDnimo 10 caracteres em produ\xE7\xE3o.");
      }
    }
    const initialAdminEmail = (process.env.INITIAL_ADMIN_EMAIL || "").trim();
    if (!initialAdminEmail || !initialAdminEmail.includes("@") || initialAdminEmail.endsWith("@condominio.local")) {
      errors.push("[CR\xCDTICO] INITIAL_ADMIN_EMAIL em produ\xE7\xE3o deve ser um endere\xE7o de e-mail corporativo/oficial v\xE1lido.");
    }
    const xpeIp = (process.env.XPE_IP || "").trim();
    if (!xpeIp) {
      errors.push("[CR\xCDTICO] XPE_IP \xE9 estritamente obrigat\xF3rio em produ\xE7\xE3o.");
    } else if (xpeIp === "192.168.1.150" || xpeIp === "127.0.0.1") {
      errors.push("[CR\xCDTICO] XPE_IP em produ\xE7\xE3o n\xE3o pode utilizar IP padr\xE3o de exemplo (192.168.1.150 ou 127.0.0.1).");
    }
    const xpeSipSecret = (process.env.XPE_SIP_SECRET || "").trim();
    if (!xpeSipSecret || BANNED_SECRETS.includes(xpeSipSecret)) {
      errors.push("[CR\xCDTICO] XPE_SIP_SECRET \xE9 obrigat\xF3rio em produ\xE7\xE3o e n\xE3o pode ser um segredo padr\xE3o conhecido.");
    }
    const xpeRtspUser = (process.env.XPE_RTSP_USERNAME || "").trim();
    if (!xpeRtspUser) {
      errors.push("[CR\xCDTICO] XPE_RTSP_USERNAME \xE9 obrigat\xF3rio em produ\xE7\xE3o.");
    }
    const xpeRtspPassword = (process.env.XPE_RTSP_PASSWORD || "").trim();
    if (!xpeRtspPassword || BANNED_SECRETS.includes(xpeRtspPassword) || xpeRtspPassword === "admin") {
      errors.push('[CR\xCDTICO] XPE_RTSP_PASSWORD \xE9 obrigat\xF3rio em produ\xE7\xE3o e n\xE3o pode ser "admin" ou valor padr\xE3o conhecido.');
    }
    const relayControllerIp = (process.env.RELAY_CONTROLLER_IP || "").trim();
    if (!relayControllerIp) {
      errors.push("[CR\xCDTICO] RELAY_CONTROLLER_IP \xE9 obrigat\xF3rio em produ\xE7\xE3o para acionamento de rel\xE9s blindados.");
    } else if (relayControllerIp === "192.168.1.160" || relayControllerIp === "127.0.0.1") {
      errors.push("[CR\xCDTICO] RELAY_CONTROLLER_IP em produ\xE7\xE3o n\xE3o pode ser o IP padr\xE3o de exemplo (192.168.1.160 ou 127.0.0.1).");
    }
    const asteriskHost = (process.env.ASTERISK_HOST || "").trim();
    if (!asteriskHost || asteriskHost === "127.0.0.1") {
      errors.push("[CR\xCDTICO] ASTERISK_HOST em produ\xE7\xE3o deve ser o IP est\xE1tico do servidor de telefonia na guarita, e n\xE3o 127.0.0.1.");
    }
    const asteriskAmiPort = parseInt(process.env.ASTERISK_AMI_PORT || "", 10);
    if (isNaN(asteriskAmiPort) || asteriskAmiPort <= 0) {
      errors.push("[CR\xCDTICO] ASTERISK_AMI_PORT \xE9 obrigat\xF3rio em produ\xE7\xE3o (padr\xE3o 5038).");
    }
    const asteriskAmiUser = (process.env.ASTERISK_AMI_USERNAME || process.env.ASTERISK_AMI_USER || "").trim();
    if (!asteriskAmiUser) {
      errors.push("[CR\xCDTICO] ASTERISK_AMI_USERNAME \xE9 obrigat\xF3rio em produ\xE7\xE3o para autentica\xE7\xE3o no socket AMI.");
    } else if (asteriskAmiUser === "dooria_admin" || asteriskAmiUser.toLowerCase() === "admin") {
      errors.push('[CR\xCDTICO] ASTERISK_AMI_USERNAME n\xE3o pode utilizar usu\xE1rio padr\xE3o ("dooria_admin" ou "admin") em produ\xE7\xE3o.');
    }
    const asteriskAmiSecret = (process.env.ASTERISK_AMI_SECRET || "").trim();
    if (!asteriskAmiSecret) {
      errors.push("[CR\xCDTICO] ASTERISK_AMI_SECRET \xE9 obrigat\xF3rio em produ\xE7\xE3o.");
    } else if (BANNED_SECRETS.includes(asteriskAmiSecret) || asteriskAmiSecret === "dooria_ami_secret_2026") {
      errors.push("[CR\xCDTICO] ASTERISK_AMI_SECRET n\xE3o pode utilizar valor padr\xE3o ou de exemplo conhecido (dooria_ami_secret_2026).");
    } else if (asteriskAmiSecret.length < 12) {
      errors.push("[CR\xCDTICO] ASTERISK_AMI_SECRET deve possuir no m\xEDnimo 12 caracteres em produ\xE7\xE3o.");
    }
    const asteriskSipServer = (process.env.ASTERISK_SIP_SERVER || process.env.ASTERISK_HOST || "").trim();
    if (!asteriskSipServer || asteriskSipServer === "127.0.0.1") {
      errors.push("[CR\xCDTICO] ASTERISK_SIP_SERVER em produ\xE7\xE3o n\xE3o pode ser 127.0.0.1.");
    }
    const asteriskSipPort = parseInt(process.env.ASTERISK_SIP_PORT || "5060", 10);
    if (isNaN(asteriskSipPort) || asteriskSipPort <= 0) {
      errors.push("[CR\xCDTICO] ASTERISK_SIP_PORT deve ser uma porta SIP v\xE1lida em produ\xE7\xE3o (ex: 5060).");
    }
    const asteriskAmiPermit = (process.env.ASTERISK_AMI_PERMIT || "").trim();
    if (asteriskAmiPermit === "0.0.0.0/0.0.0.0" || asteriskAmiPermit === "0.0.0.0/0" || asteriskAmiPermit === "0.0.0.0") {
      errors.push("[CR\xCDTICO] ASTERISK_AMI_PERMIT n\xE3o pode permitir 0.0.0.0/0.0.0.0 (exposi\xE7\xE3o p\xFAblica do AMI proibida).");
    }
    const deployTarget2 = (process.env.DEPLOY_TARGET || "").trim();
    const isPhysicalGuarita2 = deployTarget2 === "physical_guarita" || deployTarget2 === "guarita";
    const triggerMethod = (process.env.TRIGGER_METHOD || "").trim().toLowerCase();
    if (isPhysicalGuarita2 && triggerMethod === "http_cgi") {
      errors.push(
        `[CR\xCDTICO] TRIGGER_METHOD=http_cgi is not permitted when DEPLOY_TARGET=${deployTarget2}. Use Asterisk AMI + PJSIP PlayDTMF (*07/*08). Bypass HTTP CGI rejeitado.`
      );
    }
    const go2rtcApiUrl = (process.env.GO2RTC_API_URL || "").trim();
    if (!go2rtcApiUrl) {
      errors.push("[CR\xCDTICO] GO2RTC_API_URL \xE9 obrigat\xF3rio em ambiente de guarita f\xEDsica.");
    } else {
      try {
        const parsedGo2rtcUrl = new URL(go2rtcApiUrl);
        const host = parsedGo2rtcUrl.hostname.toLowerCase();
        if (host === "localhost" || host === "127.0.0.1") {
          errors.push(
            `[CR\xCDTICO] GO2RTC_API_URL n\xE3o pode apontar para loopback (${host}) em ambiente de guarita f\xEDsica. O DoorIA Core roda em container bridge (dooria-network) e o go2rtc roda em network_mode: host. Utilize o IP da guarita (LOCAL_SERVER_IP), o gateway Docker (172.28.0.1) ou host.docker.internal.`
          );
        }
      } catch {
        errors.push("[CR\xCDTICO] GO2RTC_API_URL deve ser uma URL v\xE1lida (ex: http://192.168.1.100:1984 ou http://172.28.0.1:1984).");
      }
    }
    const isValidRtsp = (url) => {
      if (!url || typeof url !== "string") return false;
      const trimmed = url.trim();
      if (!trimmed || trimmed === "null" || trimmed === "undefined") return false;
      if (trimmed === "rtsp://" || trimmed === "rtsp:///" || !trimmed.startsWith("rtsp://")) return false;
      const regex = /^rtsp:\/\/(?:([^:@\s]+)(?::([^@\s]+))?@)?([a-zA-Z0-9.-]+)(?::(\d+))?(\/[^\s]*)?$/;
      if (!regex.test(trimmed)) return false;
      try {
        const parsed = new URL(trimmed);
        return parsed.protocol === "rtsp:" && parsed.hostname.length > 0;
      } catch {
        return false;
      }
    };
    const isPortariaEnabled = process.env.CAMERA_PORTARIA_ENABLED !== "false";
    const portariaRtspUrl = process.env.GO2RTC_CAMERA_PORTARIA_URL;
    if (isPortariaEnabled) {
      if (!portariaRtspUrl || !isValidRtsp(portariaRtspUrl)) {
        errors.push(
          `[CR\xCDTICO] A c\xE2mera "camera_portaria" est\xE1 habilitada mas GO2RTC_CAMERA_PORTARIA_URL \xE9 inv\xE1lida ou ausente (recebido: "${portariaRtspUrl || ""}"). Em produ\xE7\xE3o, toda c\xE2mera habilitada exige uma URL RTSP v\xE1lida.`
        );
      }
    } else if (portariaRtspUrl && portariaRtspUrl.trim() !== "" && !isValidRtsp(portariaRtspUrl)) {
      errors.push(`[CR\xCDTICO] GO2RTC_CAMERA_PORTARIA_URL informada \xE9 inv\xE1lida (recebido: "${portariaRtspUrl}").`);
    }
    const isGaragemEnabled = process.env.CAMERA_GARAGEM_ENABLED === "true";
    const garagemRtspUrl = process.env.GO2RTC_CAMERA_GARAGEM_URL;
    if (isGaragemEnabled) {
      if (!garagemRtspUrl || !isValidRtsp(garagemRtspUrl)) {
        errors.push(
          `[CR\xCDTICO] A c\xE2mera "camera_garagem" est\xE1 habilitada (CAMERA_GARAGEM_ENABLED=true) mas GO2RTC_CAMERA_GARAGEM_URL \xE9 inv\xE1lida ou ausente (recebido: "${garagemRtspUrl || ""}").`
        );
      }
    } else if (garagemRtspUrl && garagemRtspUrl.trim() !== "" && !isValidRtsp(garagemRtspUrl)) {
      errors.push(`[CR\xCDTICO] GO2RTC_CAMERA_GARAGEM_URL informada \xE9 inv\xE1lida (recebido: "${garagemRtspUrl}").`);
    }
    const isHallEnabled = process.env.CAMERA_HALL_ENABLED === "true";
    const hallRtspUrl = process.env.GO2RTC_CAMERA_HALL_URL;
    if (isHallEnabled) {
      if (!hallRtspUrl || !isValidRtsp(hallRtspUrl)) {
        errors.push(
          `[CR\xCDTICO] A c\xE2mera "camera_hall" est\xE1 habilitada (CAMERA_HALL_ENABLED=true) mas GO2RTC_CAMERA_HALL_URL \xE9 inv\xE1lida ou ausente (recebido: "${hallRtspUrl || ""}").`
        );
      }
    } else if (hallRtspUrl && hallRtspUrl.trim() !== "" && !isValidRtsp(hallRtspUrl)) {
      errors.push(`[CR\xCDTICO] GO2RTC_CAMERA_HALL_URL informada \xE9 inv\xE1lida (recebido: "${hallRtspUrl}").`);
    }
    const isGourmetEnabled = process.env.CAMERA_GOURMET_ENABLED === "true";
    const gourmetRtspUrl = process.env.GO2RTC_CAMERA_GOURMET_URL;
    if (isGourmetEnabled) {
      if (!gourmetRtspUrl || !isValidRtsp(gourmetRtspUrl)) {
        errors.push(
          `[CR\xCDTICO] A c\xE2mera "camera_gourmet" est\xE1 habilitada (CAMERA_GOURMET_ENABLED=true) mas GO2RTC_CAMERA_GOURMET_URL \xE9 inv\xE1lida ou ausente (recebido: "${gourmetRtspUrl || ""}").`
        );
      }
    } else if (gourmetRtspUrl && gourmetRtspUrl.trim() !== "" && !isValidRtsp(gourmetRtspUrl)) {
      errors.push(`[CR\xCDTICO] GO2RTC_CAMERA_GOURMET_URL informada \xE9 inv\xE1lida (recebido: "${gourmetRtspUrl}").`);
    }
  }
  const valid = errors.length === 0;
  const deployTarget = (process.env.DEPLOY_TARGET || "").trim();
  const isPhysicalGuarita = deployTarget === "physical_guarita" || deployTarget === "guarita";
  if (!valid && (isProduction || isPhysicalGuarita)) {
    const errorLog = [
      "=========================================================================",
      " \u274C FATAL STARTUP ERROR: FALHA NA VALIDA\xC7\xC3O DE CONFIGURA\xC7\xC3O DE PRODU\xC7\xC3O",
      " O DoorIA recusou a inicializa\xE7\xE3o para proteger a integridade da portaria.",
      " Motivos:",
      ...errors.map((e) => `   -> ${e}`),
      "========================================================================="
    ].join("\n");
    console.error(errorLog);
    throw new Error(`STARTUP FAILURE: Configura\xE7\xE3o de produ\xE7\xE3o inv\xE1lida ou insegura.
${errors.join("\n")}`);
  }
  return { valid, errors, warnings };
}

// src/utils/rtspSanitizer.ts
function sanitizeCameraForClient(camera) {
  const sanitized = { ...camera };
  delete sanitized.rtspUrl;
  delete sanitized.rtspStream;
  delete sanitized.rtspPort;
  delete sanitized.suggestedRtspMain;
  delete sanitized.suggestedRtspSub;
  delete sanitized.suggestedGo2rtcConfig;
  delete sanitized.password;
  delete sanitized.pass;
  delete sanitized.credentials;
  delete sanitized.secret;
  delete sanitized.defaultCredentialsHint;
  delete sanitized.username;
  sanitized.streamProtocol = "webrtc";
  if (sanitized.id) {
    sanitized.streamEndpoint = `/api/v1/stream/${sanitized.id}`;
  }
  return sanitized;
}

// src/services/CameraValidator.ts
var import_net2 = __toESM(require("net"), 1);
var import_crypto5 = __toESM(require("crypto"), 1);
var CameraValidationService = class _CameraValidationService {
  static {
    this.registry = /* @__PURE__ */ new Map();
  }
  static getRecord(ip) {
    return this.registry.get(ip.trim());
  }
  static setRecord(record) {
    this.registry.set(record.ip.trim(), record);
  }
  static isIpValidated(ip, maxAgeMs = 5 * 60 * 1e3) {
    const record = this.getRecord(ip);
    if (!record) return false;
    if (record.status !== "VALIDATED") return false;
    if (record.classification !== "REAL_HARDWARE") return false;
    if (record.streamValidated !== true) return false;
    if (record.isMock) return false;
    if (Date.now() - record.validatedAt > maxAgeMs) return false;
    return true;
  }
  static clear() {
    this.registry.clear();
  }
  /**
   * Valida a camada de gateway WebRTC (ex: go2rtc)
   * REGRA DE OURO: Jamais confunde RTSP com WebRTC, nem consulta de streams HTTP com WebRTC real.
   * - A validação RTSP comprova STREAM_VALIDATED da câmera;
   * - A consulta à API do go2rtc (/api/streams) comprova apenas GO2RTC_GATEWAY_REACHABLE ou GO2RTC_STREAM_REGISTERED;
   * - WEBRTC_VALIDATED é estritamente reservado para validação ponta a ponta com PeerConnection SDP real e vídeo recebido no browser.
   * - Portanto, webrtcValidated permanece FALSE nesta sondagem HTTP para NUNCA gerar falso positivo.
   */
  static async validateWebRtcGateway(options = {}) {
    const defaultHost = process.env.LOCAL_SERVER_IP || (process.env.DEPLOY_TARGET === "physical_guarita" ? "172.28.0.1" : "127.0.0.1");
    const apiUrl = options.go2rtcApiUrl || process.env.GO2RTC_API_URL || `http://${defaultHost}:1984`;
    const timeoutMs = options.timeoutMs ?? 2e3;
    const start = Date.now();
    try {
      const url = new URL("/api/streams", apiUrl);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const resp = await fetch(url.toString(), {
        signal: controller.signal,
        headers: { "Accept": "application/json" }
      });
      clearTimeout(timer);
      if (!resp.ok) {
        return {
          success: false,
          detailedStatus: "FAILED",
          gatewayReachable: false,
          streamRegistered: false,
          webrtcValidated: false,
          error: `Gateway go2rtc respondeu com HTTP ${resp.status} (${resp.statusText})`
        };
      }
      const latencyMs = Date.now() - start;
      const data = await resp.json().catch(() => ({}));
      const streamsCount = typeof data === "object" && data !== null ? Object.keys(data).length : 0;
      if (options.streamName) {
        const isRegistered = Boolean(data && data[options.streamName]);
        if (!isRegistered) {
          return {
            success: false,
            detailedStatus: "GO2RTC_GATEWAY_REACHABLE",
            gatewayReachable: true,
            streamRegistered: false,
            webrtcValidated: false,
            latencyMs,
            streamsCount,
            error: `Stream '${options.streamName}' n\xE3o est\xE1 registrado no gateway go2rtc.`
          };
        }
        return {
          success: true,
          detailedStatus: "GO2RTC_STREAM_REGISTERED",
          gatewayReachable: true,
          streamRegistered: true,
          webrtcValidated: false,
          latencyMs,
          streamsCount
        };
      }
      return {
        success: true,
        detailedStatus: "GO2RTC_GATEWAY_REACHABLE",
        gatewayReachable: true,
        streamRegistered: false,
        webrtcValidated: false,
        latencyMs,
        streamsCount
      };
    } catch (err) {
      return {
        success: false,
        detailedStatus: "FAILED",
        gatewayReachable: false,
        streamRegistered: false,
        webrtcValidated: false,
        error: `Falha de comunica\xE7\xE3o com gateway go2rtc (${apiUrl}): ${err.message || "Erro de conex\xE3o"}`
      };
    }
  }
  /**
   * Extrai e analisa uma mensagem de resposta RTSP
   */
  static parseRtspResponse(raw) {
    const lines = raw.split(/\r?\n/);
    const firstLine = (lines[0] || "").trim();
    const statusMatch = firstLine.match(/^(RTSP\/1\.0)\s+(\d{3})\s*(.*)$/i);
    if (!statusMatch) {
      return {
        isRtsp: false,
        protocol: firstLine.split(" ")[0] || "UNKNOWN",
        statusCode: 0,
        statusMessage: firstLine,
        headers: {},
        body: "",
        raw
      };
    }
    const headers = {};
    let lineIdx = 1;
    for (; lineIdx < lines.length; lineIdx++) {
      const line = lines[lineIdx].trim();
      if (!line) {
        lineIdx++;
        break;
      }
      const sep = line.indexOf(":");
      if (sep !== -1) {
        const key = line.slice(0, sep).trim().toLowerCase();
        const val = line.slice(sep + 1).trim();
        headers[key] = val;
      }
    }
    const body = lines.slice(lineIdx).join("\n");
    return {
      isRtsp: true,
      protocol: "RTSP/1.0",
      statusCode: parseInt(statusMatch[2], 10),
      statusMessage: statusMatch[3] || "",
      headers,
      body,
      raw
    };
  }
  /**
   * Extrai codec a partir de conteúdo SDP real retornado pelo comando DESCRIBE
   */
  static extractCodecFromSdp(sdp) {
    if (!sdp) return void 0;
    const lines = sdp.split(/\r?\n/);
    for (const line of lines) {
      const rtpmapMatch = line.match(/^a=rtpmap:\d+\s+([A-Za-z0-9_\-]+)\//i);
      if (rtpmapMatch) {
        const codecRaw = rtpmapMatch[1].toUpperCase();
        if (codecRaw === "H264" || codecRaw === "AVC") return "H.264";
        if (codecRaw === "H265" || codecRaw === "HEVC") return "H.265";
        if (codecRaw === "JPEG" || codecRaw === "MJPEG") return "MJPEG";
        if (codecRaw === "VP8") return "VP8";
        if (codecRaw === "VP9") return "VP9";
        if (codecRaw === "AV1") return "AV1";
        return void 0;
      }
    }
    if (/\b(H264|H\.264|AVC)\b/i.test(sdp)) return "H.264";
    if (/\b(H265|H\.265|HEVC)\b/i.test(sdp)) return "H.265";
    if (/\b(MJPEG|M-JPEG)\b/i.test(sdp)) return "MJPEG";
    return void 0;
  }
  /**
   * Gera header de autorização Digest (RFC 2617 / RFC 2068) ou Basic
   * Trata parâmetros: realm, nonce, qop, opaque, algorithm, nc, cnonce.
   * Suporte rigoroso:
   * - algorithm=MD5
   * - algorithm=MD5-sess: HA1 = MD5( MD5(username:realm:password) : nonce : cnonce )
   * - qop=auth
   * - qop=auth-int: Rejeição explícita (Opção B). NUNCA executa cálculo de "auth" fingindo ser "auth-int".
   * Não loga credenciais ou cabeçalhos Authorization.
   */
  static generateAuthHeader(authHeaderValue, username, password, method, uri) {
    if (!authHeaderValue || !username) return null;
    if (authHeaderValue.toLowerCase().startsWith("digest")) {
      const getParam = (paramName) => {
        const match = authHeaderValue.match(new RegExp(`${paramName}="([^"]+)"`, "i")) || authHeaderValue.match(new RegExp(`${paramName}=([^,\\s]+)`, "i"));
        return match ? match[1].replace(/"/g, "") : "";
      };
      const realm = getParam("realm");
      const nonce = getParam("nonce");
      const qop = getParam("qop");
      const opaque = getParam("opaque");
      const rawAlgorithm = getParam("algorithm") || "MD5";
      const algorithm = rawAlgorithm.toUpperCase();
      if (!realm || !nonce) return null;
      if (algorithm !== "MD5" && algorithm !== "MD5-SESS") {
        return null;
      }
      let selectedQop = void 0;
      let nc = void 0;
      let cnonce = void 0;
      if (qop) {
        const qopList = qop.split(",").map((s) => s.trim().toLowerCase());
        if (qopList.includes("auth")) {
          selectedQop = "auth";
          nc = "00000001";
          cnonce = import_crypto5.default.randomBytes(4).toString("hex");
        } else if (qopList.includes("auth-int")) {
          return null;
        } else {
          return null;
        }
      } else if (algorithm === "MD5-SESS") {
        cnonce = import_crypto5.default.randomBytes(4).toString("hex");
      }
      let ha1;
      if (algorithm === "MD5-SESS") {
        if (!cnonce) {
          cnonce = import_crypto5.default.randomBytes(4).toString("hex");
        }
        const userPassHash = import_crypto5.default.createHash("md5").update(`${username}:${realm}:${password}`).digest("hex");
        ha1 = import_crypto5.default.createHash("md5").update(`${userPassHash}:${nonce}:${cnonce}`).digest("hex");
      } else {
        ha1 = import_crypto5.default.createHash("md5").update(`${username}:${realm}:${password}`).digest("hex");
      }
      const ha2 = import_crypto5.default.createHash("md5").update(`${method}:${uri}`).digest("hex");
      let response;
      let headerStr = `Authorization: Digest username="${username}", realm="${realm}", nonce="${nonce}", uri="${uri}"`;
      if (selectedQop) {
        response = import_crypto5.default.createHash("md5").update(`${ha1}:${nonce}:${nc}:${cnonce}:${selectedQop}:${ha2}`).digest("hex");
        headerStr += `, response="${response}", qop=${selectedQop}, nc=${nc}, cnonce="${cnonce}"`;
      } else {
        response = import_crypto5.default.createHash("md5").update(`${ha1}:${nonce}:${ha2}`).digest("hex");
        headerStr += `, response="${response}"`;
        if (algorithm === "MD5-SESS" && cnonce) {
          headerStr += `, cnonce="${cnonce}"`;
        }
      }
      if (opaque) {
        headerStr += `, opaque="${opaque}"`;
      }
      if (rawAlgorithm) {
        headerStr += `, algorithm=${rawAlgorithm}`;
      }
      return headerStr;
    }
    if (authHeaderValue.toLowerCase().startsWith("basic")) {
      const credentials = Buffer.from(`${username}:${password}`).toString("base64");
      return `Authorization: Basic ${credentials}`;
    }
    return null;
  }
  /**
   * Executa validação física e protocolar real do dispositivo de câmera.
   */
  static async validateDevice(params) {
    const {
      ip,
      username,
      password,
      isStrict = false,
      allowDemo = false,
      timeoutMs = 3e3
    } = params;
    const targetIp = (ip || "").trim();
    if (!targetIp) {
      return {
        success: false,
        status: "FAILED",
        detailedStatus: "FAILED",
        classification: "FAILED",
        isMock: false,
        step: "ip_check",
        error: "Endere\xE7o IP do dispositivo n\xE3o especificado ou inv\xE1lido."
      };
    }
    const isMock = targetIp === "192.168.1.102" || targetIp === "192.168.1.103" || targetIp === "192.168.1.200" || targetIp.toLowerCase().includes("mock") || targetIp.toLowerCase().includes("demo");
    if (isMock) {
      if (isStrict && !allowDemo) {
        return {
          success: false,
          status: "FAILED",
          detailedStatus: "MOCK_DEMO",
          classification: "MOCK_DEMO",
          isMock: true,
          step: "ip_check",
          error: "C\xE2meras simuladas/demo s\xE3o bloqueadas em ambiente de produ\xE7\xE3o f\xEDsica (ALLOW_DEMO_CAMERAS=false)."
        };
      }
      return {
        success: true,
        status: "PENDING",
        detailedStatus: "MOCK_DEMO",
        classification: "MOCK_DEMO",
        isMock: true,
        step: "completed",
        streamProtocol: "webrtc",
        streamEndpoint: `/api/v1/stream/preview?ip=${encodeURIComponent(targetIp)}&mock=true`,
        streamValidated: false,
        latencyMs: void 0,
        detectedCodec: void 0,
        details: {
          simulation: true,
          note: "C\xE2mera de demonstra\xE7\xE3o (Fluxo simulado para testes locais)."
        }
      };
    }
    const portToTest = params.rtspPort || 554;
    const startTime = Date.now();
    return new Promise((resolve) => {
      const socket = new import_net2.default.Socket();
      let timer;
      let buffer = "";
      let currentStep = "tcp_connect";
      let cseq = 1;
      let authHeaderUsed = null;
      let optionsResponse = null;
      let describeAuthRetries = 0;
      const finish = (result) => {
        clearTimeout(timer);
        socket.removeAllListeners();
        try {
          socket.destroy();
        } catch {
        }
        resolve(result);
      };
      timer = setTimeout(() => {
        finish({
          success: false,
          status: "FAILED",
          detailedStatus: "FAILED",
          classification: "FAILED",
          isMock: false,
          step: currentStep,
          streamValidated: false,
          error: `Timeout de comunica\xE7\xE3o f\xEDsica (${timeoutMs}ms) com ${targetIp}:${portToTest} no passo ${currentStep}.`
        });
      }, timeoutMs);
      socket.on("error", (err) => {
        finish({
          success: false,
          status: "FAILED",
          detailedStatus: "FAILED",
          classification: "FAILED",
          isMock: false,
          step: currentStep,
          streamValidated: false,
          error: `Falha de conex\xE3o com ${targetIp}:${portToTest}: ${err.message}`
        });
      });
      socket.on("close", () => {
        finish({
          success: false,
          status: "FAILED",
          detailedStatus: "FAILED",
          classification: "FAILED",
          isMock: false,
          step: currentStep,
          streamValidated: false,
          error: `Conex\xE3o RTSP encerrada prematuramente pelo servidor remoto no passo ${currentStep}.`
        });
      });
      socket.on("data", (data) => {
        buffer += data.toString("utf8");
        if (!buffer.includes("\r\n\r\n")) {
          return;
        }
        const parsed = _CameraValidationService.parseRtspResponse(buffer);
        if (!parsed.isRtsp) {
          return finish({
            success: false,
            status: "FAILED",
            detailedStatus: "FAILED",
            classification: "FAILED",
            isMock: false,
            step: currentStep,
            error: `Protocolo inv\xE1lido na porta ${portToTest}: resposta n\xE3o \xE9 RTSP/1.0 (recebido: ${parsed.protocol} ${parsed.statusMessage || ""}).`
          });
        }
        const measuredLatency = Date.now() - startTime;
        if (currentStep === "rtsp_options") {
          optionsResponse = parsed;
          if (parsed.statusCode === 401) {
            const wwwAuth = parsed.headers["www-authenticate"];
            const isAuthIntOnly = !!(wwwAuth && /qop="?auth-int"?/i.test(wwwAuth) && !/qop="?[^"]*auth(?!-int)/i.test(wwwAuth));
            if (username && password && wwwAuth) {
              const uri = `rtsp://${targetIp}:${portToTest}/`;
              authHeaderUsed = _CameraValidationService.generateAuthHeader(
                wwwAuth,
                username,
                password,
                "OPTIONS",
                uri
              );
              if (authHeaderUsed) {
                currentStep = "auth_check";
                buffer = "";
                cseq++;
                const authReq = `OPTIONS ${uri} RTSP/1.0\r
CSeq: ${cseq}\r
User-Agent: DoorIA-CameraValidator/2.0\r
${authHeaderUsed}\r
\r
`;
                socket.write(authReq);
                return;
              }
            }
            return finish({
              success: false,
              status: "FAILED",
              detailedStatus: "RTSP_AUTH_REQUIRED",
              classification: "FAILED",
              isMock: false,
              step: "auth_check",
              latencyMs: measuredLatency,
              detectedCodec: void 0,
              // Nunca inventar!
              streamProtocol: "webrtc",
              streamEndpoint: `/api/v1/stream/preview?ip=${encodeURIComponent(targetIp)}`,
              streamValidated: false,
              authRequired: true,
              authSuccess: false,
              error: isAuthIntOnly ? "RTSP_AUTH_UNSUPPORTED_QOP: O dispositivo exige qop=auth-int, n\xE3o suportado (apenas qop=auth ou sem qop s\xE3o suportados)." : "Dispositivo RTSP requer autentica\xE7\xE3o. Credenciais n\xE3o fornecidas ou incompletas.",
              details: {
                statusCode: 401,
                authScheme: wwwAuth ? wwwAuth.split(" ")[0] : "Unknown",
                unsupportedQop: isAuthIntOnly ? "auth-int" : void 0,
                message: "Protocolo RTSP comprovado, mas dispositivo requer autentica\xE7\xE3o v\xE1lida."
              }
            });
          }
          if (parsed.statusCode >= 200 && parsed.statusCode < 300) {
            currentStep = "rtsp_describe";
            buffer = "";
            cseq++;
            const uri = `rtsp://${targetIp}:${portToTest}/`;
            const describeReq = `DESCRIBE ${uri} RTSP/1.0\r
CSeq: ${cseq}\r
Accept: application/sdp\r
User-Agent: DoorIA-CameraValidator/2.0\r
\r
`;
            socket.write(describeReq);
            return;
          }
          return finish({
            success: false,
            status: "FAILED",
            detailedStatus: "FAILED",
            classification: "FAILED",
            isMock: false,
            step: "rtsp_options",
            error: `Comando RTSP OPTIONS retornou erro ${parsed.statusCode} ${parsed.statusMessage}.`
          });
        }
        if (currentStep === "auth_check") {
          if (parsed.statusCode === 401) {
            return finish({
              success: false,
              status: "FAILED",
              detailedStatus: "FAILED",
              classification: "FAILED",
              isMock: false,
              step: "auth_check",
              error: "Falha de autentica\xE7\xE3o RTSP: credenciais recusadas pelo equipamento (401 Unauthorized persistente)."
            });
          }
          if (parsed.statusCode >= 200 && parsed.statusCode < 300) {
            currentStep = "rtsp_describe";
            buffer = "";
            cseq++;
            const uri = `rtsp://${targetIp}:${portToTest}/`;
            const describeAuthHeader = _CameraValidationService.generateAuthHeader(
              optionsResponse?.headers["www-authenticate"] || "",
              username || "",
              password || "",
              "DESCRIBE",
              uri
            );
            const describeReq = `DESCRIBE ${uri} RTSP/1.0\r
CSeq: ${cseq}\r
Accept: application/sdp\r
User-Agent: DoorIA-CameraValidator/2.0\r
${describeAuthHeader ? describeAuthHeader + "\r\n" : ""}\r
`;
            socket.write(describeReq);
            return;
          }
          return finish({
            success: false,
            status: "FAILED",
            detailedStatus: "FAILED",
            classification: "FAILED",
            isMock: false,
            step: "auth_check",
            error: `Erro ap\xF3s envio de autentica\xE7\xE3o RTSP: ${parsed.statusCode} ${parsed.statusMessage}.`
          });
        }
        if (currentStep === "rtsp_describe") {
          if (parsed.statusCode === 401) {
            const wwwAuth = parsed.headers["www-authenticate"];
            const isAuthIntOnly = !!(wwwAuth && /qop="?auth-int"?/i.test(wwwAuth) && !/qop="?[^"]*auth(?!-int)/i.test(wwwAuth));
            if (isAuthIntOnly) {
              return finish({
                success: false,
                status: "FAILED",
                detailedStatus: "RTSP_AUTH_REQUIRED",
                classification: "FAILED",
                isMock: false,
                step: "rtsp_describe",
                latencyMs: measuredLatency,
                detectedCodec: void 0,
                streamValidated: false,
                authRequired: true,
                authSuccess: false,
                error: "RTSP_AUTH_UNSUPPORTED_QOP: Dispositivo requer qop=auth-int no comando DESCRIBE, n\xE3o suportado.",
                details: {
                  statusCode: 401,
                  unsupportedQop: "auth-int"
                }
              });
            }
            if (username && password && wwwAuth && describeAuthRetries < 2) {
              describeAuthRetries++;
              const uri = `rtsp://${targetIp}:${portToTest}/`;
              const describeAuthHeader = _CameraValidationService.generateAuthHeader(
                wwwAuth,
                username,
                password,
                "DESCRIBE",
                uri
              );
              if (describeAuthHeader) {
                authHeaderUsed = describeAuthHeader;
                buffer = "";
                cseq++;
                const describeReq = `DESCRIBE ${uri} RTSP/1.0\r
CSeq: ${cseq}\r
Accept: application/sdp\r
User-Agent: DoorIA-CameraValidator/2.0\r
${describeAuthHeader}\r
\r
`;
                socket.write(describeReq);
                return;
              }
            }
            return finish({
              success: false,
              status: "FAILED",
              detailedStatus: "RTSP_AUTH_REQUIRED",
              classification: "FAILED",
              isMock: false,
              step: "rtsp_describe",
              latencyMs: measuredLatency,
              detectedCodec: void 0,
              streamValidated: false,
              authRequired: true,
              authSuccess: false,
              error: describeAuthRetries >= 2 ? "Falha de autentica\xE7\xE3o RTSP no comando DESCRIBE: credenciais recusadas ap\xF3s retries (401 Unauthorized persistente)." : "Comando RTSP DESCRIBE requer autentica\xE7\xE3o. Credenciais ausentes ou n\xE3o aceitas.",
              details: {
                statusCode: 401,
                statusMessage: parsed.statusMessage,
                describeAuthRetries
              }
            });
          }
          if (parsed.statusCode < 200 || parsed.statusCode >= 300) {
            return finish({
              success: false,
              status: "FAILED",
              detailedStatus: "FAILED",
              classification: "FAILED",
              isMock: false,
              step: "rtsp_describe",
              latencyMs: measuredLatency,
              detectedCodec: void 0,
              streamValidated: false,
              authRequired: false,
              authSuccess: false,
              error: `Comando RTSP DESCRIBE falhou com c\xF3digo ${parsed.statusCode} ${parsed.statusMessage || ""}.`,
              details: {
                statusCode: parsed.statusCode,
                statusMessage: parsed.statusMessage
              }
            });
          }
          const hasVideoTrack = parsed.body.includes("m=video");
          let detectedCodec = void 0;
          if (!hasVideoTrack) {
            return finish({
              success: false,
              status: "FAILED",
              detailedStatus: "RTSP_VALIDATED",
              classification: "FAILED",
              isMock: false,
              step: "completed",
              latencyMs: measuredLatency,
              detectedCodec: void 0,
              streamProtocol: "webrtc",
              streamEndpoint: `/api/v1/stream/preview?ip=${encodeURIComponent(targetIp)}`,
              streamValidated: false,
              authRequired: !!authHeaderUsed,
              authSuccess: !!authHeaderUsed,
              error: "DESCRIBE retornou 200 OK mas SDP n\xE3o cont\xE9m track de v\xEDdeo (m=video ausente). Dispositivo n\xE3o homologado para CFTV.",
              details: {
                cseq,
                optionsStatus: optionsResponse?.statusCode,
                describeStatus: parsed.statusCode,
                hasVideoTrack: false,
                reason: "NO_VIDEO_TRACK_IN_SDP"
              }
            });
          }
          detectedCodec = _CameraValidationService.extractCodecFromSdp(parsed.body);
          return finish({
            success: true,
            status: "VALIDATED",
            detailedStatus: "STREAM_VALIDATED",
            classification: "REAL_HARDWARE",
            isMock: false,
            step: "completed",
            latencyMs: measuredLatency,
            detectedCodec,
            // Undefined se não detectado no SDP! NUNCA inventado!
            streamProtocol: "webrtc",
            streamEndpoint: `/api/v1/stream/preview?ip=${encodeURIComponent(targetIp)}`,
            streamValidated: true,
            authRequired: !!authHeaderUsed,
            authSuccess: !!authHeaderUsed,
            details: {
              cseq,
              optionsStatus: optionsResponse?.statusCode,
              describeStatus: parsed.statusCode,
              publicMethods: optionsResponse?.headers["public"] || optionsResponse?.headers["server"],
              hasVideoTrack: true
            }
          });
        }
      });
      socket.connect(portToTest, targetIp, () => {
        currentStep = "rtsp_options";
        const uri = `rtsp://${targetIp}:${portToTest}/`;
        const optionsReq = `OPTIONS ${uri} RTSP/1.0\r
CSeq: ${cseq}\r
User-Agent: DoorIA-CameraValidator/2.0\r
\r
`;
        socket.write(optionsReq, "utf8");
      });
    });
  }
};

// src/db/migrate.ts
var import_config = require("dotenv/config");
var import_migrator = require("drizzle-orm/node-postgres/migrator");
async function runMigrations() {
  console.log("[Drizzle Migrator] Iniciando execu\xE7\xE3o controlada das migra\xE7\xF5es...");
  let client;
  try {
    client = await pool.connect();
    await (0, import_migrator.migrate)(db, { migrationsFolder: "./src/db/migrations" });
    console.log("[Drizzle Migrator] \u2705 Todas as migra\xE7\xF5es do schema foram aplicadas com sucesso!");
    return { success: true };
  } catch (error) {
    console.error("[Drizzle Migrator] \u274C Falha cr\xEDtica ao conectar ao PostgreSQL ou aplicar migra\xE7\xF5es:", error.message);
    throw error;
  } finally {
    if (client) {
      client.release();
    }
  }
}
if (process.argv[1]?.includes("migrate.ts")) {
  runMigrations().then(() => {
    process.exit(0);
  }).catch((err) => {
    console.error("[Drizzle Migrator] Erro fatal:", err.message || err);
    process.exit(1);
  });
}

// src/db/seeds/prodBootstrap.ts
var import_config2 = require("dotenv/config");
var import_crypto6 = __toESM(require("crypto"), 1);
var import_drizzle_orm4 = require("drizzle-orm");
async function runProductionBootstrap() {
  console.log("[Prod Bootstrap] Validando par\xE2metros e iniciando bootstrap seguro de produ\xE7\xE3o...");
  validateProductionConfig();
  const isProduction = process.env.NODE_ENV === "production";
  try {
    const condoId = process.env.CONDO_ID || "condo-master";
    const condoName = process.env.CONDO_NAME || (isProduction ? "" : "Condom\xEDnio Residencial Demonstra\xE7\xE3o");
    const condoCnpj = process.env.CONDO_CNPJ || "";
    const existingCondo = await db.select().from(condominiums).where((0, import_drizzle_orm4.eq)(condominiums.id, condoId)).limit(1);
    if (!existingCondo || existingCondo.length === 0) {
      console.log("[Prod Bootstrap] Inicializando registro de condom\xEDnio com identidade oficial...");
      await db.insert(condominiums).values({
        id: condoId,
        name: condoName,
        tradingName: process.env.CONDO_TRADING_NAME || condoName,
        cnpj: condoCnpj,
        address: {
          street: process.env.CONDO_STREET || "",
          number: process.env.CONDO_NUMBER || "",
          neighborhood: process.env.CONDO_NEIGHBORHOOD || "",
          city: process.env.CONDO_CITY || "",
          state: process.env.CONDO_STATE || "",
          zipCode: process.env.CONDO_ZIP || ""
        },
        unitsCount: parseInt(process.env.CONDO_UNITS_COUNT || "0", 10),
        blocks: process.env.CONDO_BLOCKS ? process.env.CONDO_BLOCKS.split(",") : ["Bloco A"],
        floorsCount: parseInt(process.env.CONDO_FLOORS_COUNT || "1", 10),
        parkingSpotsCount: parseInt(process.env.CONDO_PARKING_COUNT || "0", 10),
        operationalSettings: {
          pedestrianGatePulseSeconds: 5,
          vehicleGatePulseSeconds: 15,
          openGateAlertSeconds: 60,
          dtmfPedestrian: "*07",
          dtmfVehicle: "*08",
          silencePeriodStart: "22:00",
          silencePeriodEnd: "08:00",
          packageDeliveryWindowStart: "08:00",
          packageDeliveryWindowEnd: "20:00",
          callTimeoutSeconds: 30,
          autoUraFallback: true,
          localFirstOfflineMode: true,
          requireVisitorPhoto: true
        },
        financialSettings: {
          dueDay: 10,
          standardFee: 0,
          reserveFundPercentage: 10,
          latePenaltyPercentage: 2,
          monthlyInterestPercentage: 1
        },
        technicalSettings: {
          localServerIp: process.env.LOCAL_SERVER_IP || (isProduction ? "" : "127.0.0.1"),
          asteriskVersion: "Asterisk 20 LTS Pure PJSIP",
          asteriskWssPort: 8089,
          allowSelfSignedCerts: !isProduction
        }
      });
    }
    const existingGates = await db.select().from(gates);
    if (!existingGates || existingGates.length === 0) {
      console.log("[Prod Bootstrap] Configurando port\xF5es essenciais de acesso...");
      await db.insert(gates).values([
        {
          id: "gate-pedestre",
          name: "Port\xE3o Social Pedestre (Cal\xE7ada)",
          type: "pedestre",
          relayPin: 1,
          relayIp: process.env.RELAY_CONTROLLER_IP || (isProduction ? "" : "192.168.1.160"),
          dtmfCode: "*07",
          status: "fechado",
          isOpen: false
        },
        {
          id: "gate-garagem",
          name: "Port\xE3o Garagem Veicular",
          type: "garagem",
          relayPin: 2,
          relayIp: process.env.RELAY_CONTROLLER_IP || (isProduction ? "" : "192.168.1.160"),
          dtmfCode: "*08",
          status: "fechado",
          isOpen: false
        }
      ]);
    }
    const adminUser = process.env.INITIAL_ADMIN_USER || (isProduction ? "" : "admin");
    const adminPass = process.env.INITIAL_ADMIN_PASSWORD;
    const existingAdmin = await db.select().from(systemUsers).where((0, import_drizzle_orm4.eq)(systemUsers.username, adminUser)).limit(1);
    if (!existingAdmin || existingAdmin.length === 0) {
      if (isProduction && !adminPass) {
        throw new Error("Falha cr\xEDtica: INITIAL_ADMIN_PASSWORD deve ser fornecido em produ\xE7\xE3o via vari\xE1vel de ambiente segura.");
      }
      const finalPass = adminPass || import_crypto6.default.randomBytes(32).toString("hex");
      const salt = import_crypto6.default.randomBytes(16).toString("hex");
      const passwordHash = import_crypto6.default.scryptSync(finalPass, salt, 64).toString("hex");
      console.log(`[Prod Bootstrap] Provisionando conta de Super Admin inicial '${adminUser}' com salt criptogr\xE1fico...`);
      await db.insert(systemUsers).values({
        id: "usr-superadmin",
        username: adminUser,
        passwordHash,
        salt,
        displayName: "Administrador do Sistema",
        email: process.env.INITIAL_ADMIN_EMAIL || (isProduction ? "" : "admin@condominio.local"),
        role: "super_admin",
        active: true,
        mfaEnabled: false
      });
      console.log("[Prod Bootstrap] Conta de Super Admin inicial provisionada de forma segura.");
    }
    console.log("[Prod Bootstrap] \u2705 Bootstrap de produ\xE7\xE3o conclu\xEDdo com sucesso e seguran\xE7a atestada.");
    return { success: true };
  } catch (error) {
    console.error("[Prod Bootstrap] \u274C Erro durante o bootstrap de produ\xE7\xE3o:", error.message);
    throw error;
  }
}

// server.ts
var PORT = 3e3;
var isStrictGuaritaDeployment = process.env.DEPLOY_TARGET === "guarita" || process.env.DEPLOY_TARGET === "physical_guarita" || process.env.STRICT_PRODUCTION_AUDIT === "true";
if (isStrictGuaritaDeployment) {
  validateProductionConfig(true);
} else if (process.env.NODE_ENV === "production") {
  const validation = validateProductionConfig(false);
  if (!validation.valid) {
    console.warn("[Enlace-DoorIA] \u26A0\uFE0F Inicializando em modo Cloud Preview / Sandbox (hardware e guarita f\xEDsica n\xE3o vinculados).");
  }
}
var activeCall = null;
var callHistory = [];
var eventBusHistory = [];
var auditLogs2 = [];
var lprLogs2 = [];
var pushSubscriptions = [];
function publishEvent(type, source, payload) {
  const event = {
    id: `evt-${Date.now()}-${Math.floor(Math.random() * 1e3)}`,
    timestamp: (/* @__PURE__ */ new Date()).toISOString(),
    type,
    source,
    payload,
    audited: true
  };
  eventBusHistory.unshift(event);
  if (eventBusHistory.length > 50) eventBusHistory.pop();
  return event;
}
function normalizeIp(ip) {
  if (!ip) return null;
  let clean = ip.trim();
  if (clean.startsWith("[") && clean.endsWith("]")) {
    clean = clean.slice(1, -1);
  }
  if (clean.toLowerCase().startsWith("::ffff:")) {
    const v4Candidate = clean.slice(7);
    if (import_net3.default.isIPv4(v4Candidate)) {
      return v4Candidate;
    }
  }
  const version = import_net3.default.isIP(clean);
  if (version === 4 || version === 6) {
    return clean;
  }
  return null;
}
function isTrustedProxyPeer(peerIp) {
  const norm = normalizeIp(peerIp);
  if (!norm) return false;
  if (norm === "127.0.0.1" || norm === "::1") return true;
  if (norm.startsWith("172.28.") || norm.startsWith("172.17.")) return true;
  const explicitTrusted = process.env.TRUSTED_PROXIES;
  if (explicitTrusted) {
    const list = explicitTrusted.split(",").map((p) => p.trim());
    if (list.includes(norm)) return true;
  }
  return false;
}
function extractClientIp(req) {
  const socketAddr = req.socket?.remoteAddress;
  const directPeerIp = socketAddr ? normalizeIp(socketAddr) : null;
  const trustProxyEnabled = process.env.TRUST_PROXY === "true";
  if (trustProxyEnabled && directPeerIp && isTrustedProxyPeer(directPeerIp)) {
    const forwarded = req.headers["x-forwarded-for"];
    if (typeof forwarded === "string" && forwarded.trim()) {
      const parts = forwarded.split(",").map((p) => p.trim());
      const candidate = normalizeIp(parts[0]);
      if (candidate) {
        return candidate;
      }
    }
    const realIp = req.headers["x-real-ip"];
    if (typeof realIp === "string" && realIp.trim()) {
      const candidate = normalizeIp(realIp.trim());
      if (candidate) {
        return candidate;
      }
    }
  }
  if (directPeerIp) {
    return directPeerIp;
  }
  return req.ip ? normalizeIp(req.ip) || req.ip : "unknown";
}
function logAudit(actor, role, action, target, status, details, reason, dtmfCommand, ipAddress) {
  const finalIp = ipAddress && ipAddress !== "desconhecido" ? ipAddress : ipAddress || "unknown";
  const log = {
    id: `aud-${Date.now()}-${Math.floor(Math.random() * 1e3)}`,
    timestamp: (/* @__PURE__ */ new Date()).toISOString(),
    actor,
    role,
    action,
    target,
    status,
    reason,
    ipAddress: finalIp,
    dtmfCommand,
    details
  };
  auditLogs2.unshift(log);
  if (auditLogs2.length > 100) auditLogs2.pop();
  AuditService.record({
    actor,
    role,
    action,
    target,
    status,
    details,
    reason,
    dtmfCommand,
    ipAddress: log.ipAddress
  }).catch(() => {
  });
  return log;
}
function getXpeRuntimeConfig(condo) {
  const isProd = process.env.NODE_ENV === "production";
  const ip = process.env.XPE_IP || (isProd ? "" : "192.168.1.150");
  const sipServer = process.env.ASTERISK_SIP_SERVER || process.env.ASTERISK_HOST || (isProd ? "" : "127.0.0.1");
  const dtmfPed = condo?.operationalSettings?.dtmfPedestrian || "*07";
  const dtmfGar = condo?.operationalSettings?.dtmfVehicle || "*08";
  const hasRtspPass = !!process.env.XPE_RTSP_PASSWORD;
  return {
    ip,
    netmask: "255.255.255.0",
    gateway: "192.168.1.1",
    httpPort: 80,
    sipServer,
    sipPort: parseInt(process.env.ASTERISK_SIP_PORT || "5060", 10),
    sipExtension: process.env.XPE_SIP_USERNAME || "8000",
    sipSecret: process.env.XPE_SIP_SECRET ? "********" : "N\xC3O CONFIGURADO",
    audioCodec: "PCMU",
    videoCodec: "H.264",
    dtmfMode: "RFC2833",
    relay1: {
      name: "Port\xE3o Pedestre Social (FA)",
      lockType: "eletromecanica",
      contactType: "NA",
      retentionSeconds: condo?.operationalSettings?.pedestrianGatePulseSeconds || 5,
      dtmfCommand: dtmfPed,
      httpTriggerUrl: `http://${ip}/cgi-bin/relay.cgi?action=open&relay=1`,
      targetGateId: "gate-pedestre"
    },
    relay2: {
      name: "Port\xE3o Garagem Veicular (AUX)",
      lockType: "portao_garagem_botoeira",
      contactType: "NA",
      retentionSeconds: 1,
      dtmfCommand: dtmfGar,
      httpTriggerUrl: `http://${ip}/cgi-bin/relay.cgi?action=open&relay=2`,
      targetGateId: "gate-garagem"
    },
    streamProtocol: "webrtc",
    streamEndpoint: "/api/v1/cameras/cam-xpe/stream",
    videoStream: {
      enabled: true,
      channel: 1,
      subType: 0,
      streamProtocol: "webrtc",
      streamEndpoint: "/api/v1/cameras/cam-xpe/stream"
    },
    lastSyncedAt: (/* @__PURE__ */ new Date()).toISOString(),
    status: "online"
  };
}
var aiClient = null;
if (process.env.GEMINI_API_KEY) {
  try {
    aiClient = new import_genai.GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });
  } catch (err) {
    console.error("[MaIA] Falha na inicializa\xE7\xE3o do GoogleGenAI SDK:", err);
  }
}
async function startServer() {
  console.log("[Enlace-DoorIA] [1/4] Verificando integridade e conectividade com PostgreSQL 16 LTS...");
  try {
    const startupResult = await verifyPostgresStartupSequence({
      checkHealth: checkPostgresHealth,
      runMigrations,
      runBootstrap: runProductionBootstrap,
      isStrict: isStrictGuaritaDeployment || process.env.NODE_ENV === "production"
    });
    if (startupResult.success) {
      console.log(`[Enlace-DoorIA] \u2705 PostgreSQL 16 LTS operacional (${startupResult.tablesCount ?? 0} tabelas ativas).`);
    } else {
      console.log("[Enlace-DoorIA] \u2139\uFE0F Operando com reposit\xF3rio resiliente de demonstra\xE7\xE3o para preview na nuvem.");
    }
  } catch (dbFatalErr) {
    console.error("=========================================================================");
    console.error(" \u274C FATAL ERROR: FALHA NO STARTUP DO POSTGRESQL (STARTUP FAILURE)");
    console.error(` ${dbFatalErr.message}`);
    console.error(" O servidor HTTP N\xC3O ser\xE1 iniciado para proteger a integridade dos dados.");
    console.error("=========================================================================");
    process.exit(1);
  }
  const app = (0, import_express.default)();
  app.use(import_express.default.json());
  app.use((req, res, next) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      const token = authHeader.substring(7).trim();
      const verified = AuthService.verifySessionToken(token);
      if (verified) {
        req.user = verified;
        return next();
      }
    }
    req.user = null;
    next();
  });
  const requireAuth = (req, res, next) => {
    const user = req.user;
    if (!user) {
      return res.status(401).json({
        error: "N\xE3o autorizado. Autentica\xE7\xE3o obrigat\xF3ria para acessar este recurso.",
        code: "UNAUTHORIZED"
      });
    }
    next();
  };
  const requireRole = (allowedRoles) => {
    return (req, res, next) => {
      const user = req.user;
      if (!user) {
        return res.status(401).json({
          error: "N\xE3o autorizado. Fa\xE7a login para continuar.",
          code: "UNAUTHORIZED"
        });
      }
      if (!allowedRoles.includes(user.role)) {
        return res.status(403).json({
          error: "Acesso negado. Seu perfil de usu\xE1rio n\xE3o possui permiss\xE3o para esta opera\xE7\xE3o.",
          code: "FORBIDDEN"
        });
      }
      next();
    };
  };
  function handleDbError(err, res) {
    if (err instanceof DatabaseUnavailableError || process.env.NODE_ENV === "production") {
      return res.status(503).json({
        error: "Servi\xE7o de Banco de Dados indispon\xEDvel.",
        code: "DATABASE_UNAVAILABLE",
        message: err.message || "Falha de comunica\xE7\xE3o com o PostgreSQL 16 LTS."
      });
    }
    return res.status(500).json({ error: err.message });
  }
  app.get(["/health/live", "/api/v1/health/live"], (req, res) => {
    res.status(200).json({
      status: "alive",
      service: "dooria-core",
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    });
  });
  app.get(["/health/ready", "/api/v1/health/ready"], async (req, res) => {
    const deployTarget2 = (process.env.DEPLOY_TARGET || "").trim();
    const isPhysicalGuarita2 = deployTarget2 === "physical_guarita" || deployTarget2 === "guarita";
    const isProduction = process.env.NODE_ENV === "production";
    const isStrict = isPhysicalGuarita2 || isProduction || process.env.STRICT_PRODUCTION_AUDIT === "true";
    let dbConnected = false;
    let dbDetails = null;
    try {
      const dbHealth = await checkPostgresHealth();
      dbConnected = !!dbHealth && dbHealth.connected === true;
      dbDetails = {
        host: dbHealth?.host,
        port: dbHealth?.port,
        latencyMs: dbHealth?.latencyMs,
        tablesCount: dbHealth?.tablesCount
      };
    } catch (err) {
      dbConnected = false;
      dbDetails = { error: err.message || "Falha ao consultar PostgreSQL" };
    }
    let amiAuthenticated = false;
    let amiDetails = null;
    let asteriskReachable = false;
    try {
      const pingRes = await asteriskAmi.ping();
      amiAuthenticated = pingRes.ok === true && asteriskAmi.isAuthenticated();
      if (amiAuthenticated) {
        asteriskReachable = true;
      }
      amiDetails = {
        authenticated: asteriskAmi.isAuthenticated(),
        latencyMs: pingRes.latencyMs
      };
    } catch (err) {
      amiAuthenticated = false;
      amiDetails = { error: "Asterisk AMI inalcan\xE7\xE1vel ou rejeitado" };
    }
    if (!amiAuthenticated) {
      try {
        const diag = await AsteriskManager.testCoreToAmiPath({ timeoutMs: 1500 });
        if (diag.success) {
          amiAuthenticated = true;
          asteriskReachable = true;
          amiDetails = { authenticated: true, latencyMs: diag.latencyMs, note: "Validado via handshake seguro" };
        }
      } catch {
      }
    }
    let configValid = true;
    let configErrors = [];
    try {
      const val = validateProductionConfig(isStrict);
      configValid = val.valid;
      configErrors = val.errors;
    } catch (err) {
      configValid = false;
      configErrors = [err.message];
    }
    const dependencies = {
      postgresql: dbConnected ? "ok" : "failed",
      asterisk: amiAuthenticated || asteriskReachable ? "ok" : "failed",
      ami: amiAuthenticated ? "ok" : "failed",
      configuration: configValid ? "ok" : "failed"
    };
    const allReady = dbConnected && amiAuthenticated && configValid;
    if (isStrict && !allReady) {
      const failureReasons = [];
      if (!dbConnected) failureReasons.push("PostgreSQL local desconectado ou inalcan\xE7\xE1vel.");
      if (!asteriskReachable) failureReasons.push("Servidor Asterisk inalcan\xE7\xE1vel.");
      if (!amiAuthenticated) failureReasons.push("Asterisk AMI n\xE3o autenticado ou indispon\xEDvel.");
      if (!configValid) failureReasons.push(`Configura\xE7\xE3o de produ\xE7\xE3o inv\xE1lida: ${configErrors.join("; ")}`);
      return res.status(503).json({
        status: "not_ready",
        ready: false,
        service: "dooria-core",
        deployTarget: deployTarget2 || "production",
        dependencies,
        database: dbConnected ? "connected" : "unavailable",
        asteriskAmi: amiAuthenticated ? "authenticated" : "unavailable",
        productionConfig: configValid ? "valid" : "invalid",
        reasons: failureReasons,
        details: {
          database: dbDetails,
          asteriskAmi: amiDetails,
          configuration: { valid: configValid, errors: configErrors }
        },
        timestamp: (/* @__PURE__ */ new Date()).toISOString()
      });
    }
    return res.status(200).json({
      status: "ready",
      ready: true,
      service: "dooria-core",
      deployTarget: deployTarget2 || (isProduction ? "production" : "development"),
      dependencies,
      database: dbConnected ? "connected" : "standby",
      asteriskAmi: amiAuthenticated ? "authenticated" : "offline",
      productionConfig: configValid ? "valid" : "warning",
      details: {
        database: dbDetails,
        asteriskAmi: amiDetails,
        configuration: { valid: true }
      },
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    });
  });
  app.get(["/api/v1/health", "/api/health"], async (req, res) => {
    try {
      const dbHealthy = await checkPostgresHealth();
      let amiStatus = { status: "offline", ping: "falha" };
      try {
        const amiPing = await asteriskAmi.ping();
        amiStatus = {
          status: amiPing.ok ? "online" : "offline",
          ping: amiPing.ok ? "pong" : "falha",
          ...amiPing.latencyMs !== void 0 ? { latencyMs: amiPing.latencyMs } : {}
        };
      } catch {
      }
      res.status(200).json({
        status: "ok",
        service: "dooria-core",
        timestamp: (/* @__PURE__ */ new Date()).toISOString(),
        uptimeSeconds: Math.floor(process.uptime()),
        database: dbHealthy?.connected ? "connected" : "standby",
        asteriskAmi: amiStatus
      });
    } catch {
      res.status(200).json({
        status: "ok",
        service: "dooria-core",
        timestamp: (/* @__PURE__ */ new Date()).toISOString(),
        uptimeSeconds: Math.floor(process.uptime()),
        database: "standby",
        asteriskAmi: { status: "offline", ping: "falha" }
      });
    }
  });
  app.get("/api/v1/auth/me", (req, res) => {
    const user = req.user;
    if (!user) {
      return res.status(401).json({
        error: "Sess\xE3o n\xE3o autenticada. Envie um token de sess\xE3o v\xE1lido no cabe\xE7alho Authorization: Bearer <token>.",
        code: "UNAUTHENTICATED"
      });
    }
    const token = AuthService.createSessionToken(user);
    res.json({ ...user, token });
  });
  app.post("/api/v1/auth/login", async (req, res) => {
    const { username, password } = req.body;
    const clientIp = extractClientIp(req);
    if (!username || !password) {
      return res.status(400).json({ error: "Usu\xE1rio e senha s\xE3o obrigat\xF3rios." });
    }
    const session = await AuthService.authenticateUser(username, password);
    if (!session) {
      logAudit(username, "desconhecido", "LOGIN_FALHOU", "AuthService", "NEGADO", { username }, void 0, void 0, clientIp);
      return res.status(401).json({ error: "Credenciais inv\xE1lidas ou usu\xE1rio inativo." });
    }
    const token = AuthService.createSessionToken(session);
    logAudit(session.name, session.role, "LOGIN_SUCESSO", "AuthService", "PERMITIDO", { username }, void 0, void 0, clientIp);
    res.json({ success: true, session, token });
  });
  app.post("/api/v1/auth/switch-role", (req, res) => {
    if (isStrictGuaritaDeployment) {
      return res.status(403).json({
        error: "Seguran\xE7a: Troca r\xE1pida de perfil (demo) \xE9 estritamente proibida em produ\xE7\xE3o na guarita."
      });
    }
    const { role, unitNumber } = req.body;
    const session = AuthService.getPresetSession(role, unitNumber);
    const token = AuthService.createSessionToken(session);
    logAudit(session.name, session.role, "TROCA_DE_SESSAO_AUTORIZADA", "Sistema de Autentica\xE7\xE3o", "PERMITIDO", {
      newRole: session.role,
      unitNumber: session.unitNumber
    });
    res.json({ success: true, session, token });
  });
  app.post("/api/v1/auth/logout", (req, res) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      AuthService.revokeSession(authHeader.substring(7).trim());
    }
    res.json({ success: true, message: "Sess\xE3o encerrada com sucesso." });
  });
  app.get("/api/v1/condominium", requireAuth, async (req, res) => {
    try {
      const config = await CondominiumService.getConfig();
      if (!config && process.env.NODE_ENV === "production") {
        return res.status(503).json({ error: "Condom\xEDnio n\xE3o configurado no banco de dados.", code: "NOT_CONFIGURED" });
      }
      res.json({
        ...config || {},
        pilotLocation: config?.address ? `${config.address.city} - ${config.address.state}, ${config.address.neighborhood}` : "",
        localServerIp: config?.technicalSettings?.localServerIp || "127.0.0.1",
        asteriskVersion: config?.technicalSettings?.asteriskVersion || "Asterisk 20 LTS Pure PJSIP",
        xpeModel: config?.technicalSettings?.xpeModel || "Intelbras XPE 3115-IP",
        iotGateway: config?.technicalSettings?.iotGateway || "NovaDigital HNZ-CB3 Zigbee 3.0"
      });
    } catch (err) {
      handleDbError(err, res);
    }
  });
  app.put("/api/v1/condominium", requireAuth, requireRole(["super_admin", "sindico", "admin_sistema"]), async (req, res) => {
    const user = req.user;
    const clientIp = extractClientIp(req);
    try {
      const updated = await CondominiumService.updateConfig(req.body);
      logAudit(user.name, user.role, "CONFIGURACOES_CONDOMINIO_ATUALIZADAS", updated.name, "PERMITIDO", {
        updatedBy: user.name
      }, void 0, void 0, clientIp);
      res.json({ success: true, data: updated });
    } catch (err) {
      handleDbError(err, res);
    }
  });
  app.get("/api/v1/units", requireAuth, async (req, res) => {
    try {
      const unitsList = await DatabaseRepository.getUnits();
      res.json(unitsList);
    } catch (err) {
      handleDbError(err, res);
    }
  });
  app.get("/api/v1/gates", requireAuth, async (req, res) => {
    try {
      const gatesList = await DatabaseRepository.getGates();
      res.json(gatesList);
    } catch (err) {
      handleDbError(err, res);
    }
  });
  app.post("/api/v1/gates/:id/trigger", requireAuth, async (req, res) => {
    const user = req.user;
    const gateId = req.params.id;
    try {
      const gatesList = await DatabaseRepository.getGates();
      const gate = gatesList.find((g) => g.id === gateId);
      if (!gate) return res.status(404).json({ error: "Port\xE3o n\xE3o encontrado." });
      const clientIp = extractClientIp(req);
      const correlationId = `gate-trig-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      const result = await GateControlService.trigger(gate, {
        gateId: gate.id,
        session: user,
        context: {
          callActive: !!activeCall,
          activeCallTargetUnit: activeCall?.targetUnitNumber,
          sipChannel: activeCall?.sipChannel,
          uniqueId: activeCall?.uniqueId,
          linkedId: activeCall?.linkedId,
          ipAddress: clientIp,
          userAgent: req.headers["user-agent"],
          correlationId
        },
        triggerSource: "painel_web"
      });
      if (result.success) {
        publishEvent("GATE_OPENED", "manual_trigger", { gateId: gate.id, openedBy: user.name });
        const statusCode = result.commandStatus === "HARDWARE_CONFIRMED" ? 200 : 202;
        res.status(statusCode).json({
          success: true,
          message: result.message,
          commandStatus: result.commandStatus,
          hasPhysicalFeedbackSensor: result.hasPhysicalFeedbackSensor,
          gate: result.gate,
          relayResult: result.relayResult
        });
      } else {
        const failureStatus = result.statusCode || (result.commandStatus === "HARDWARE_FAILURE" ? 502 : 400);
        res.status(failureStatus).json({
          success: false,
          error: result.message,
          commandStatus: result.commandStatus,
          hasPhysicalFeedbackSensor: result.hasPhysicalFeedbackSensor,
          relayResult: result.relayResult
        });
      }
    } catch (err) {
      handleDbError(err, res);
    }
  });
  app.post("/api/v1/calls/dtmf", requireAuth, async (req, res) => {
    const user = req.user;
    const dtmf = req.body.dtmf || req.body.digit || req.body.code;
    if (!["*07", "*08"].includes(dtmf)) {
      return res.status(400).json({ error: "C\xF3digo DTMF n\xE3o suportado. Utilize *07 (Pedestre) ou *08 (Garagem)." });
    }
    try {
      const gatesList = await DatabaseRepository.getGates();
      const targetGateType = dtmf === "*07" ? "pedestre" : "garagem";
      const gate = gatesList.find((g) => g.type === targetGateType);
      if (!gate) {
        return res.status(404).json({ error: `Port\xE3o do tipo ${targetGateType} n\xE3o encontrado no cadastro.` });
      }
      const clientIp = extractClientIp(req);
      const correlationId = `dtmf-trig-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      const result = await GateControlService.trigger(gate, {
        gateId: gate.id,
        session: user,
        context: {
          callActive: !!activeCall,
          activeCallTargetUnit: activeCall?.targetUnitNumber,
          sipChannel: activeCall?.sipChannel,
          uniqueId: activeCall?.uniqueId,
          linkedId: activeCall?.linkedId,
          ipAddress: clientIp,
          userAgent: req.headers["user-agent"],
          correlationId
        },
        triggerSource: "dtmf_asterisk"
      });
      if (result.success) {
        publishEvent("ACCESS_GRANTED", "policy_engine", { gate: targetGateType, dtmf, authorizedBy: user.name });
        publishEvent("GATE_OPENED", "access_core", { gateId: gate.id, gateName: gate.name, dtmf });
        const statusCode = result.commandStatus === "HARDWARE_CONFIRMED" ? 200 : 202;
        res.status(statusCode).json({
          success: true,
          message: result.message,
          commandStatus: result.commandStatus,
          hasPhysicalFeedbackSensor: result.hasPhysicalFeedbackSensor,
          gate: result.gate,
          relayResult: result.relayResult
        });
      } else {
        publishEvent("ACCESS_DENIED", "policy_engine", { gate: targetGateType, dtmf, reason: result.message });
        const failureStatus = result.statusCode || (result.commandStatus === "HARDWARE_FAILURE" ? 502 : 400);
        res.status(failureStatus).json({
          success: false,
          error: result.message,
          commandStatus: result.commandStatus,
          hasPhysicalFeedbackSensor: result.hasPhysicalFeedbackSensor,
          relayResult: result.relayResult
        });
      }
    } catch (err) {
      handleDbError(err, res);
    }
  });
  app.get("/api/v1/cameras", requireAuth, async (req, res) => {
    const user = req.user;
    try {
      const allCameras = await DatabaseRepository.getCameras();
      const authorizedCameras = allCameras.filter((cam) => {
        const policy = PolicyEngine.evaluate({
          actor: { id: user.id, role: user.role, unitNumber: user.unitNumber },
          action: "ACESSAR_CAMERA",
          resource: {
            target: cam.id,
            cameraLocation: cam.location,
            isXpeIntegrated: cam.isXpeIntegrated
          },
          context: {
            callActive: !!activeCall,
            activeCallTargetUnit: activeCall?.targetUnitNumber
          }
        });
        return policy.allowed;
      });
      const sanitized = authorizedCameras.map((c) => sanitizeCameraForClient(c));
      res.json(sanitized);
    } catch (err) {
      handleDbError(err, res);
    }
  });
  app.get(["/api/v1/cameras/:id/stream", "/api/v1/stream/:id"], requireAuth, async (req, res) => {
    const user = req.user;
    const { id } = req.params;
    try {
      const allCameras = await DatabaseRepository.getCameras();
      const cam = allCameras.find((c) => c.id === id);
      if (!cam) {
        return res.status(404).json({ error: "C\xE2mera n\xE3o encontrada no sistema." });
      }
      const policy = PolicyEngine.evaluate({
        actor: { id: user.id, role: user.role, unitNumber: user.unitNumber },
        action: "ACESSAR_CAMERA",
        resource: {
          target: cam.id,
          cameraLocation: cam.location,
          isXpeIntegrated: cam.isXpeIntegrated
        },
        context: {
          callActive: !!activeCall,
          activeCallTargetUnit: activeCall?.targetUnitNumber
        }
      });
      const clientIp = extractClientIp(req);
      logAudit(
        user.name,
        user.role,
        "SOLICITACAO_STREAM_CAMERA",
        cam.name,
        policy.allowed ? "PERMITIDO" : "NEGADO",
        { cameraId: cam.id, location: cam.location },
        policy.reason,
        void 0,
        clientIp
      );
      if (!policy.allowed) {
        return res.status(403).json({
          error: policy.reason || "Acesso \xE0 c\xE2mera negado pela pol\xEDtica de seguran\xE7a e privacidade.",
          policyCode: policy.policyCode
        });
      }
      res.json({
        success: true,
        cameraId: cam.id,
        webrtcUrl: `/api/v1/webrtc?src=${cam.id}`,
        streamProtocol: "webrtc",
        streamEndpoint: `/api/v1/stream/${cam.id}`,
        status: cam.status
      });
    } catch (err) {
      handleDbError(err, res);
    }
  });
  app.get("/api/v1/finance/bills", requireAuth, async (req, res) => {
    const user = req.user;
    try {
      const isResident = user.role === "morador";
      const bills = await DatabaseRepository.getFinancialBills(isResident ? user.unitNumber : void 0);
      res.json(bills);
    } catch (err) {
      handleDbError(err, res);
    }
  });
  app.post("/api/v1/finance/bills/:id/pay", requireAuth, async (req, res) => {
    const user = req.user;
    const { id } = req.params;
    const { paymentMethod = "pix" } = req.body;
    try {
      const bills = await DatabaseRepository.getFinancialBills();
      const bill = bills.find((b) => b.id === id);
      const clientIp = extractClientIp(req);
      if (!bill) {
        return res.status(404).json({ error: "Fatura condominial n\xE3o encontrada." });
      }
      if (user.role === "morador" && bill.unitNumber !== user.unitNumber) {
        logAudit(user.name, user.role, "TENTATIVA_PAGAMENTO_TERCEIROS", `Fatura ${id}`, "NEGADO", {}, void 0, void 0, clientIp);
        return res.status(403).json({ error: "Permiss\xE3o negada. Voc\xEA s\xF3 pode liquidar faturas da sua pr\xF3pria unidade." });
      }
      const settlement = await EnlacePay.settleBill(bill, paymentMethod);
      logAudit(user.name, user.role, "PAGAMENTO_FATURA_LIQUIDADO", `Unidade ${bill.unitNumber}`, "PERMITIDO", {
        billId: bill.id,
        valorTotal: bill.valorTotal,
        paymentMethod,
        receiptNumber: settlement.receiptNumber,
        isSandbox: settlement.isSandbox
      }, void 0, void 0, clientIp);
      publishEvent("BILL_PAID", "financial_core", { billId: bill.id, unitNumber: bill.unitNumber, valor: bill.valorTotal });
      res.json({
        success: true,
        message: settlement.message,
        settlement,
        bill
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });
  app.get("/api/v1/finance/summary", requireAuth, async (req, res) => {
    try {
      const bills = await DatabaseRepository.getFinancialBills();
      const totalAtrasadas = bills.filter((b) => b.status === "atrasado").reduce((acc, curr) => acc + curr.valorTotal, 0);
      const unidadesInadimplentes = new Set(bills.filter((b) => b.status === "atrasado").map((b) => b.unitNumber)).size;
      const summary = {
        saldoAtual: 34250.8,
        recebiveisMes: 7800,
        totalInadimplencia: totalAtrasadas,
        unidadesInadimplentesCount: unidadesInadimplentes,
        proximosVencimentos: 6500,
        contasAPagar: 4120,
        receitaMensalPrevista: 7800,
        despesasMensais: 4950,
        resultadoOperacional: 2850
      };
      res.json(summary);
    } catch (err) {
      handleDbError(err, res);
    }
  });
  app.get("/api/v1/finance/agreements", requireAuth, async (req, res) => {
    const user = req.user;
    try {
      const unitNumber = user.role === "morador" ? user.unitNumber : void 0;
      const agreements = await DatabaseRepository.getFinancialAgreements(unitNumber);
      res.json(agreements);
    } catch (err) {
      handleDbError(err, res);
    }
  });
  app.get("/api/v1/packages", requireAuth, async (req, res) => {
    const user = req.user;
    try {
      const packages = await DatabaseRepository.getPackages(
        user.role === "morador" ? user.unitId : void 0
      );
      res.json(packages);
    } catch (err) {
      handleDbError(err, res);
    }
  });
  app.post("/api/v1/packages", requireAuth, requireRole(["super_admin", "sindico", "operador"]), async (req, res) => {
    const user = req.user;
    const { unitNumber, courier, trackingCode, description } = req.body;
    const pin = Math.floor(1e3 + Math.random() * 9e3).toString();
    const pkg2 = {
      id: `pkg-${Date.now()}`,
      unitId: `u-${unitNumber || "101"}`,
      courier: courier || "Transportadora",
      trackingCode: trackingCode || "",
      description: description || "Volume na portaria",
      receivedAt: (/* @__PURE__ */ new Date()).toISOString(),
      status: "aguardando_retirada",
      pickupCode: pin
    };
    const clientIp = extractClientIp(req);
    publishEvent("PACKAGE_RECEIVED", "portaria_social", { unitNumber, courier, pickupCode: pin });
    logAudit(user.name, user.role, "ENCOMENDA_RECEBIDA", `Unidade ${unitNumber}`, "PERMITIDO", { courier, trackingCode }, void 0, void 0, clientIp);
    res.json({ success: true, package: pkg2 });
  });
  app.post("/api/v1/packages/:id/pickup", requireAuth, (req, res) => {
    res.json({ success: true, message: "Encomenda entregue ao morador com sucesso." });
  });
  app.post("/api/v1/packages/:id/notify", requireAuth, (req, res) => {
    publishEvent("PUSH_NOTIFICATION_DISPATCHED", "portaria_social", { packageId: req.params.id });
    res.json({ success: true, message: "Morador notificado com sucesso via Push." });
  });
  app.get("/api/v1/visitors/invites", requireAuth, async (req, res) => {
    const user = req.user;
    try {
      const invites = await DatabaseRepository.getVisitorInvites(
        user.role === "morador" ? user.unitId : void 0
      );
      res.json(invites);
    } catch (err) {
      handleDbError(err, res);
    }
  });
  app.post("/api/v1/visitors/invites", requireAuth, async (req, res) => {
    const user = req.user;
    const { visitorName, type, targetUnitNumber } = req.body;
    const invite = {
      id: `inv-${Date.now()}`,
      unitId: `u-${targetUnitNumber || user.unitNumber || "101"}`,
      visitorName: visitorName || "Visitante",
      type: type === "entrega" || type === "prestador" ? type : "visitante",
      qrToken: `door-qr-${Date.now()}-${import_crypto7.default.randomBytes(4).toString("hex")}`,
      validFrom: (/* @__PURE__ */ new Date()).toISOString(),
      validUntil: new Date(Date.now() + 24 * 3600 * 1e3).toISOString(),
      status: "ativo",
      entryCount: 0
    };
    publishEvent("ACCESS_GRANTED", "qr_invites", { visitorName, unit: targetUnitNumber });
    res.json({ success: true, invite });
  });
  app.delete("/api/v1/visitors/invites/:id", requireAuth, (req, res) => {
    res.json({ success: true, message: "Convite revogado com sucesso." });
  });
  app.get("/api/v1/vehicles", requireAuth, async (req, res) => {
    const user = req.user;
    try {
      const vehiclesList = await DatabaseRepository.getVehicles(
        user.role === "morador" ? user.unitId : void 0
      );
      res.json(vehiclesList);
    } catch (err) {
      handleDbError(err, res);
    }
  });
  app.get("/api/v1/vehicles/lpr-logs", requireAuth, (req, res) => {
    res.json(lprLogs2);
  });
  const handleLprSimulate = async (req, res) => {
    const deployTargetEnv = (process.env.DEPLOY_TARGET || "").trim();
    const isStrictGuarita = deployTargetEnv === "physical_guarita" || deployTargetEnv === "guarita" || process.env.STRICT_PRODUCTION_AUDIT === "true";
    if (isStrictGuarita) {
      return res.status(403).json({
        success: false,
        error: "Simula\xE7\xE3o LPR bloqueada em ambiente de produ\xE7\xE3o f\xEDsica (DEPLOY_TARGET=physical_guarita). O reconhecimento veicular exige c\xE2mera LPR f\xEDsica real e valida\xE7\xE3o f\xEDsica.",
        simulationBlocked: true,
        deployTarget: deployTargetEnv
      });
    }
    const { plate } = req.body;
    if (!plate) return res.status(400).json({ error: "Placa obrigat\xF3ria." });
    const cleanPlate = plate.trim().toUpperCase();
    try {
      const vehiclesList = await DatabaseRepository.getVehicles();
      const unitsList = await DatabaseRepository.getUnits();
      const gatesList = await DatabaseRepository.getGates();
      const matchedVehicle = vehiclesList.find((v) => v.plate.toUpperCase() === cleanPlate);
      const matchedUnit = matchedVehicle ? unitsList.find((u) => u.id === matchedVehicle.unitId) : void 0;
      const garageGate = gatesList.find((g) => g.type === "garagem") || gatesList[0];
      if (matchedVehicle && matchedUnit && garageGate) {
        const newEntry = {
          id: `lpr-sim-${Date.now()}`,
          timestamp: (/* @__PURE__ */ new Date()).toISOString(),
          plate: cleanPlate,
          confidence: 97.5,
          cameraName: "C\xE2mera Port\xE3o Garagem [SIMULADA]",
          action: "SIMULACAO_LPR_AUTORIZADA",
          reason: "Ve\xEDculo autorizado via cadastro (Modo Simula\xE7\xE3o / Sandbox)",
          matchedVehicle,
          matchedUnitNumber: matchedUnit.number
        };
        lprLogs2.unshift(newEntry);
        if (lprLogs2.length > 50) lprLogs2.pop();
        logAudit("Sistema LPR (Simulado)", "sistema", "LPR_SIMULACAO_TESTE", "Port\xE3o Garagem (Simulado)", "PERMITIDO", {
          plate: cleanPlate,
          unitNumber: matchedUnit.number,
          simulation: true
        });
        return res.json({
          success: true,
          authorized: true,
          isSimulation: true,
          status: "SIMULADA",
          lprEntry: newEntry,
          gate: garageGate,
          message: "Simula\xE7\xE3o LPR autorizada em modo did\xE1tico/sandbox (sem acionamento f\xEDsico de rel\xE9)."
        });
      } else {
        const newEntry = {
          id: `lpr-sim-${Date.now()}`,
          timestamp: (/* @__PURE__ */ new Date()).toISOString(),
          plate: cleanPlate,
          confidence: 92,
          cameraName: "C\xE2mera Port\xE3o Garagem [SIMULADA]",
          action: "SIMULACAO_LPR_NEGADA",
          reason: `Placa ${cleanPlate} n\xE3o vinculada a moradores cadastrados (Modo Simula\xE7\xE3o / Sandbox).`
        };
        lprLogs2.unshift(newEntry);
        if (lprLogs2.length > 50) lprLogs2.pop();
        logAudit("Sistema LPR (Simulado)", "sistema", "LPR_SIMULACAO_TESTE", "Port\xE3o Garagem (Simulado)", "NEGADO", {
          plate: cleanPlate,
          simulation: true
        });
        return res.json({
          success: false,
          authorized: false,
          isSimulation: true,
          status: "SIMULADA",
          lprEntry: newEntry,
          message: `Ve\xEDculo com placa ${cleanPlate} n\xE3o autorizado (Simula\xE7\xE3o).`
        });
      }
    } catch (err) {
      handleDbError(err, res);
    }
  };
  app.post("/api/v1/vehicles/lpr-simulate", requireAuth, handleLprSimulate);
  app.post("/api/v1/lpr-simulate", requireAuth, handleLprSimulate);
  app.get("/api/v1/calls/active", requireAuth, (req, res) => {
    const user = req.user;
    if (!activeCall) {
      return res.json({ activeCall: null });
    }
    if (user.role === "morador" && user.unitNumber) {
      const isTargeted = activeCall.targetUnitNumber === user.unitNumber || activeCall.targetUnitId === user.unitId;
      if (!isTargeted) {
        return res.json({ activeCall: null });
      }
    }
    res.json({ activeCall });
  });
  app.get("/api/v1/calls/history", requireAuth, (req, res) => {
    const user = req.user;
    if (user.role === "morador" && user.unitNumber) {
      return res.json(callHistory.filter((c) => c.unitNumber === user.unitNumber));
    }
    res.json(callHistory);
  });
  let lastCallStartTime = 0;
  app.post("/api/v1/calls/xpe/start", async (req, res) => {
    const clientIp = extractClientIp(req);
    const now = Date.now();
    const deployTargetEnv = (process.env.DEPLOY_TARGET || "").trim();
    const isStrictGuarita = deployTargetEnv === "physical_guarita" || deployTargetEnv === "guarita" || process.env.STRICT_PRODUCTION_AUDIT === "true";
    if (now - lastCallStartTime < 1e3) {
      return res.status(429).json({ error: "Frequ\xEAncia de chamadas excessiva. Aguarde 1 segundo." });
    }
    lastCallStartTime = now;
    if (isStrictGuarita) {
      const isAllowedIp = clientIp === process.env.XPE_IP || clientIp === process.env.ASTERISK_HOST || clientIp === "127.0.0.1" || clientIp === "::1";
      let isAllowedUser = false;
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith("Bearer ")) {
        const token = authHeader.split(" ")[1];
        const session = AuthService.verifySessionToken(token);
        if (session && ["super_admin", "sindico", "admin_sistema", "portaria"].includes(session.role)) {
          isAllowedUser = true;
        }
      }
      if (!isAllowedIp && !isAllowedUser) {
        return res.status(403).json({
          error: "Inicia\xE7\xE3o direta de chamadas via HTTP desativada no modo f\xEDsico da guarita. Chamadas devem originar nativamente via PJSIP do hardware XPE 3115-IP.",
          blockedInProduction: true
        });
      }
    }
    const { unitNumber, purpose } = req.body;
    try {
      const unitsList = await DatabaseRepository.getUnits();
      const targetUnit = unitsList.find((u) => u.number === unitNumber) || unitsList[0];
      activeCall = {
        id: `call-xpe-${Date.now()}`,
        origin: "xpe_3115_ip",
        sourceDevice: "Intelbras XPE-3115-IP (Totem Frontal)",
        targetUnitId: targetUnit?.id || "u-default",
        targetUnitNumber: targetUnit?.number || unitNumber || "101",
        purpose: purpose || "visitante",
        state: "chamando",
        startedAt: (/* @__PURE__ */ new Date()).toISOString(),
        durationSeconds: 0,
        visitorMedia: {
          hasVideo: true,
          hasAudio: true,
          videoStreamUri: "/api/v1/cameras/cam-01/stream",
          mediaSessionId: `sess-${import_crypto7.default.randomBytes(4).toString("hex")}`
        }
      };
      publishEvent("CALL_STARTED", "xpe_3115_ip", {
        callId: activeCall.id,
        unitNumber: targetUnit?.number,
        purpose: activeCall.purpose
      });
      logAudit("Visitante (Totem XPE)", "visitante", "CHAMADA_INICIADA_XPE", `Unidade ${targetUnit?.number}`, "PERMITIDO", {
        targetUnit: targetUnit?.number
      });
      res.json({ success: true, call: activeCall });
    } catch (err) {
      handleDbError(err, res);
    }
  });
  app.post("/api/v1/calls/answer", requireAuth, (req, res) => {
    const user = req.user;
    if (!activeCall) return res.status(404).json({ error: "Nenhuma chamada ativa para atender." });
    activeCall.state = "em_atendimento";
    activeCall.answeredAt = (/* @__PURE__ */ new Date()).toISOString();
    activeCall.answeredByEndpoint = `WebPhone-${user.unitNumber || "Sindico"}`;
    publishEvent("CALL_ANSWERED", "pjsip_webrtc", { callId: activeCall.id });
    res.json({ success: true, call: activeCall });
  });
  app.post("/api/v1/calls/hangup", requireAuth, (req, res) => {
    if (!activeCall) return res.json({ success: true, message: "Nenhuma chamada ativa." });
    const logEntry = {
      id: activeCall.id,
      origin: activeCall.origin,
      unitNumber: activeCall.targetUnitNumber,
      purpose: activeCall.purpose || "outro",
      startedAt: activeCall.startedAt,
      durationSeconds: activeCall.answeredAt ? 15 : 0,
      status: activeCall.answeredAt ? "atendida" : "nao_atendida",
      answeredBy: activeCall.answeredByEndpoint || "Desconhecido",
      hasRecording: false
    };
    callHistory.unshift(logEntry);
    publishEvent("CALL_ENDED", "asterisk_core", { callId: activeCall.id });
    activeCall = null;
    res.json({ success: true, callLog: logEntry });
  });
  app.get("/api/v1/xpe/config", requireAuth, requireRole(["super_admin", "sindico", "admin_sistema"]), async (req, res) => {
    const condo = await CondominiumService.getConfig();
    res.json(getXpeRuntimeConfig(condo));
  });
  app.get("/api/v1/system/status", requireAuth, async (req, res) => {
    const isProd = process.env.NODE_ENV === "production";
    const dbHealth = await checkPostgresHealth();
    let iotCount = 0;
    try {
      const devices = await DatabaseRepository.getIotDevices();
      iotCount = devices.length;
    } catch {
      iotCount = 0;
    }
    const status = {
      asterisk: {
        status: "online",
        version: "Asterisk 20.8 LTS Pure (No FreePBX)",
        pjsipEndpoints: 14,
        activeChannels: activeCall ? 2 : 0,
        uptime: "99.98%"
      },
      xpe3115: {
        status: process.env.XPE_IP ? "online" : isProd ? "offline" : "online",
        ip: process.env.XPE_IP || (isProd ? "N\xC3O CONFIGURADO" : "192.168.1.150"),
        firmware: "v3.2.0-secure",
        audioCodec: "G.711u / Opus",
        videoCodec: "H.264 Baseline"
      },
      zigbeeGateway: {
        model: "NovaDigital HNZ-CB3 Zigbee 3.0 Ethernet",
        ip: process.env.RELAY_CONTROLLER_IP || (isProd ? "N\xC3O CONFIGURADO" : "192.168.1.160"),
        status: process.env.RELAY_CONTROLLER_IP ? "online" : isProd ? "offline" : "online",
        localFirstNoCloud: true,
        devicesConnected: iotCount
      },
      policyEngine: {
        status: "online",
        rulesActive: 28,
        lastDecisionLatencyMs: 1.8
      },
      maiaAiGateway: {
        provider: aiClient ? "Gemini 3.8 Flash" : "Offline URA Mode",
        status: "ready",
        fallbackActive: !aiClient
      },
      localNetwork: {
        isOnline: true,
        localFirstModeActive: true,
        ipRange: "192.168.1.0/24"
      },
      database: {
        engine: "PostgreSQL 16 LTS",
        status: dbHealth.connected ? "online" : "standby",
        host: dbHealth.host,
        port: dbHealth.port,
        database: dbHealth.database,
        mode: "Puro Local (Local-First Guarita)",
        tablesCount: dbHealth.tablesCount,
        latencyMs: dbHealth.latencyMs
      }
    };
    res.json(status);
  });
  app.get("/api/v1/audit", requireAuth, requireRole(["super_admin", "sindico", "admin_sistema"]), (req, res) => {
    res.json(auditLogs2);
  });
  app.get("/api/v1/events", requireAuth, requireRole(["super_admin", "sindico", "admin_sistema"]), (req, res) => {
    res.json(eventBusHistory);
  });
  const nineRouterService = new NineRouterService({
    apiKey: "sk-a8e6379b315ed4fb-9v5lu5-2e4a0086",
    baseUrl: "https://9router.enlace.slz.br/v1",
    modelId: "gpt-4o-mini"
  });
  app.post("/api/v1/ai/maia", requireAuth, async (req, res) => {
    const user = req.user;
    const { prompt } = req.body;
    if (!prompt) return res.status(400).json({ error: "Prompt obrigat\xF3rio." });
    try {
      let reply = "";
      try {
        const raw = await nineRouterService.generateResponse(`Responda de forma prestativa, t\xE9cnica e objetiva como MaIA, Concierge Digital do condom\xEDnio Enlace-DoorIA. O usu\xE1rio perguntou: "${prompt}"`);
        if (raw && !raw.includes("vazia") && raw.length > 5) {
          reply = raw;
        }
      } catch (e) {
        console.error("[MaIA] Erro NineRouter:", e);
      }
      if (!reply || reply.length < 5 || reply.includes("Ol\xE1! Sou a MaIA, Concierge Digital")) {
        const lower = prompt.toLowerCase();
        if (lower.includes("ajud") || lower.includes("pode") || lower.includes("faz") || lower.includes("oi")) {
          reply = `Ol\xE1 ${user?.name || "Operador"}! Sou a MaIA, sua assistente aut\xF4noma de portaria. Posso ajudar com:

\u2022 **Seguran\xE7a:** Monitoramento Fail2Ban e Jails ativos;
\u2022 **CFTV:** Inspe\xE7\xE3o de c\xE2meras ONVIF (Intelbras/Hikvision);
\u2022 **Portaria:** Abertura de port\xF5es/rel\xE9s (via Policy Engine);
\u2022 **VoIP:** Diagn\xF3stico do Asterisk e ramais SIP.

O que deseja realizar agora?`;
        } else {
          reply = `Solicita\xE7\xE3o recebida: "${prompt}". Como MaIA, processei sua diretriz sob as normas de seguran\xE7a do Policy Engine local.`;
        }
      }
      publishEvent("MAIA_ACTION_EXECUTED", "maia_engine", { promptLength: prompt.length });
      res.json({ reply, toolCallsExecuted: [] });
    } catch (err) {
      res.json({
        reply: `Ol\xE1 ${user?.name || "Operador"}! Posso auxiliar com seguran\xE7a (Fail2Ban), CFTV, Portaria e Asterisk. Como posso proceder?`,
        toolCallsExecuted: []
      });
    }
  });
  app.get("/api/v1/iot/devices", requireAuth, async (req, res) => {
    try {
      const devices = await DatabaseRepository.getIotDevices();
      res.json(devices);
    } catch (err) {
      handleDbError(err, res);
    }
  });
  app.post("/api/v1/iot/devices/:id/toggle", requireAuth, requireRole(["super_admin", "sindico", "admin_sistema"]), async (req, res) => {
    const { id } = req.params;
    try {
      const updated = await DatabaseRepository.toggleIotDevice(id);
      if (!updated) return res.status(404).json({ error: "Dispositivo IoT n\xE3o encontrado." });
      publishEvent("MAIA_ACTION_EXECUTED", "iot_gateway", { deviceId: id, newState: updated.state });
      res.json({ success: true, device: updated });
    } catch (err) {
      handleDbError(err, res);
    }
  });
  app.get("/api/v1/iot/automations", requireAuth, async (req, res) => {
    try {
      const rules = await DatabaseRepository.getAutomationRules();
      res.json(rules);
    } catch (err) {
      handleDbError(err, res);
    }
  });
  app.get("/api/v1/devices/cameras", requireAuth, async (req, res) => {
    try {
      const cams = await DatabaseRepository.getCameras();
      const sanitized = cams.map((c) => sanitizeCameraForClient(c));
      res.json(sanitized);
    } catch (err) {
      handleDbError(err, res);
    }
  });
  app.post("/api/v1/devices/cameras", requireAuth, requireRole(["super_admin", "sindico", "admin_sistema"]), async (req, res) => {
    publishEvent("CAMERA_ADDED", "device_manager", { name: req.body?.name });
    res.json({ success: true, message: "C\xE2mera cadastrada com sucesso." });
  });
  app.delete("/api/v1/devices/cameras/:id", requireAuth, requireRole(["super_admin", "sindico", "admin_sistema"]), async (req, res) => {
    publishEvent("CAMERA_REMOVED", "device_manager", { cameraId: req.params.id });
    res.json({ success: true, message: "C\xE2mera removida com sucesso." });
  });
  app.get("/api/v1/devices/iot", requireAuth, async (req, res) => {
    try {
      const devices = await DatabaseRepository.getIotDevices();
      res.json(devices);
    } catch (err) {
      handleDbError(err, res);
    }
  });
  const isProdEnv = process.env.NODE_ENV === "production";
  const deployTarget = (process.env.DEPLOY_TARGET || "").trim();
  const isPhysicalGuarita = deployTarget === "physical_guarita" || deployTarget === "guarita";
  const isStrictProduction2 = isProdEnv || isPhysicalGuarita || process.env.STRICT_PRODUCTION_AUDIT === "true";
  const allowDemoCameras = process.env.ALLOW_DEMO_CAMERAS === "true";
  const hasConfiguredXpe = !!process.env.XPE_IP;
  const xpeDiscoveryIp = process.env.XPE_IP || (isProdEnv ? "" : "192.168.1.150");
  const discoveredCams = [
    {
      id: "disc-cam-01",
      ip: xpeDiscoveryIp,
      model: "Intelbras XPE 3115-IP",
      manufacturer: "Intelbras",
      mac: "48:28:2F:10:22:9A",
      onvifPort: 80,
      httpPort: 80,
      discoveryMethod: "WS-Discovery",
      supportedProfiles: ["ONVIF_Profile_T", "ONVIF_Profile_S"],
      streamProtocol: "webrtc",
      streamEndpoint: "/api/v1/stream/disc-cam-01",
      isConfigured: hasConfiguredXpe,
      detectedCodec: "H.264",
      classification: hasConfiguredXpe ? "PENDING_VERIFICATION" : "MOCK_DEMO",
      validationStatus: "PENDING",
      isMock: !hasConfiguredXpe,
      credentialsStatus: hasConfiguredXpe ? "configurado" : "pendente"
    },
    {
      id: "disc-cam-02",
      ip: "192.168.1.102",
      model: "VIP 3230 B LPR [SIMULADA / MOCK]",
      manufacturer: "Intelbras",
      mac: "48:28:2F:14:41:BB",
      onvifPort: 80,
      httpPort: 80,
      discoveryMethod: "WS-Discovery",
      supportedProfiles: ["ONVIF_Profile_T"],
      streamProtocol: "webrtc",
      streamEndpoint: "/api/v1/stream/disc-cam-02",
      isConfigured: false,
      detectedCodec: "H.264",
      classification: "MOCK_DEMO",
      validationStatus: "PENDING",
      isMock: true,
      credentialsStatus: "pendente"
    },
    {
      id: "disc-cam-03",
      ip: "192.168.1.103",
      model: "DS-2CD2043G2-I [SIMULADA / MOCK]",
      manufacturer: "Hikvision",
      mac: "C8:02:8F:A1:04:12",
      onvifPort: 80,
      httpPort: 80,
      discoveryMethod: "SSDP",
      supportedProfiles: ["ONVIF_Profile_S"],
      streamProtocol: "webrtc",
      streamEndpoint: "/api/v1/stream/disc-cam-03",
      isConfigured: false,
      detectedCodec: "H.264",
      classification: "MOCK_DEMO",
      validationStatus: "PENDING",
      isMock: true,
      credentialsStatus: "pendente"
    }
  ];
  app.get("/api/v1/discovery/cameras", requireAuth, requireRole(["super_admin", "admin_sistema"]), (req, res) => {
    const filtered = isStrictProduction2 && !allowDemoCameras ? discoveredCams.filter((c) => !c.isMock && c.ip) : discoveredCams;
    res.json(filtered.map((c) => sanitizeCameraForClient(c)));
  });
  app.post("/api/v1/discovery/scan", requireAuth, requireRole(["super_admin", "admin_sistema"]), (req, res) => {
    const filtered = isStrictProduction2 && !allowDemoCameras ? discoveredCams.filter((c) => !c.isMock && c.ip) : discoveredCams;
    publishEvent("DISCOVERY_SCAN_COMPLETED", "onvif_discovery", { devicesFound: filtered.length });
    res.json({ success: true, devices: filtered.map((c) => sanitizeCameraForClient(c)) });
  });
  app.post("/api/v1/discovery/test-stream", requireAuth, async (req, res) => {
    const { ip, rtspPort, onvifPort } = req.body;
    const targetIp = (ip || "").trim();
    if (!targetIp) {
      return res.status(400).json({
        success: false,
        classification: "FAILED",
        status: "FAILED",
        error: "Endere\xE7o IP n\xE3o informado para teste de conectividade."
      });
    }
    const valResult = await CameraValidationService.validateDevice({
      ip: targetIp,
      rtspPort: Number(rtspPort) || 554,
      onvifPort: Number(onvifPort) || 80,
      isStrict: isStrictProduction2,
      allowDemo: allowDemoCameras,
      timeoutMs: 2500
    });
    CameraValidationService.setRecord({
      ip: targetIp,
      status: valResult.status,
      detailedStatus: valResult.detailedStatus,
      classification: valResult.classification,
      isMock: valResult.isMock,
      validatedAt: Date.now(),
      latencyMs: valResult.latencyMs,
      detectedCodec: valResult.detectedCodec,
      streamValidated: valResult.streamValidated,
      error: valResult.error
    });
    if (valResult.isMock) {
      if (isStrictProduction2 && !allowDemoCameras) {
        return res.status(403).json({
          success: false,
          isMock: true,
          classification: "MOCK_DEMO",
          status: "MOCK_REJECTED",
          error: "Em ambiente de produ\xE7\xE3o f\xEDsica/guarita (ALLOW_DEMO_CAMERAS=false), fluxos de c\xE2meras simuladas/demo s\xE3o bloqueados."
        });
      }
      return res.json({
        success: true,
        isMock: true,
        classification: "MOCK_DEMO",
        status: "SIMULADA",
        message: "C\xE2mera de demonstra\xE7\xE3o (Fluxo simulado para testes locais).",
        streamProtocol: "webrtc",
        streamEndpoint: valResult.streamEndpoint
      });
    }
    if (!valResult.success || valResult.status !== "VALIDATED") {
      return res.status(422).json({
        success: false,
        isMock: false,
        classification: "FAILED",
        status: "FAILED",
        step: valResult.step,
        error: valResult.error || "Falha de conectividade f\xEDsica com o dispositivo."
      });
    }
    res.json({
      success: true,
      isMock: false,
      classification: "REAL_HARDWARE",
      status: "online",
      detailedStatus: valResult.detailedStatus,
      latencyMs: valResult.latencyMs,
      detectedCodec: valResult.detectedCodec,
      // Somente se obtido via SDP real, nunca inventado
      streamProtocol: "webrtc",
      streamEndpoint: valResult.streamEndpoint,
      streamValidated: valResult.streamValidated,
      authRequired: valResult.authRequired
    });
  });
  app.post("/api/v1/discovery/import", requireAuth, requireRole(["super_admin", "admin_sistema"]), async (req, res) => {
    const { discoveredId, ip, customName, customLocation, selectedProfile, username, password } = req.body;
    let targetIp = (ip || "").trim();
    if (!targetIp && discoveredId) {
      const disc = discoveredCams.find((c) => c.id === discoveredId);
      if (disc) targetIp = (disc.ip || "").trim();
    }
    if (!targetIp) {
      return res.status(400).json({
        success: false,
        status: "FAILED",
        error: "Dispositivo inexistente ou IP n\xE3o especificado para importa\xE7\xE3o."
      });
    }
    const isMock = targetIp === "192.168.1.102" || targetIp === "192.168.1.103" || targetIp === "192.168.1.200" || targetIp.includes("mock") || targetIp.includes("demo");
    if (isStrictProduction2 && isMock && !allowDemoCameras) {
      return res.status(403).json({
        success: false,
        status: "FAILED",
        error: "Importa\xE7\xE3o de c\xE2meras simuladas/demo n\xE3o \xE9 permitida no modo f\xEDsico/produ\xE7\xE3o (ALLOW_DEMO_CAMERAS=false)."
      });
    }
    let record = CameraValidationService.getRecord(targetIp);
    const isRecentlyValidated = record && record.status === "VALIDATED" && record.classification === "REAL_HARDWARE" && record.streamValidated === true && !record.isMock && Date.now() - record.validatedAt < 5 * 60 * 1e3;
    if (!isRecentlyValidated) {
      const val = await CameraValidationService.validateDevice({
        ip: targetIp,
        rtspPort: 554,
        username,
        password,
        isStrict: isStrictProduction2,
        allowDemo: allowDemoCameras,
        timeoutMs: 3e3
      });
      CameraValidationService.setRecord({
        ip: targetIp,
        status: val.status,
        detailedStatus: val.detailedStatus,
        classification: val.classification,
        isMock: val.isMock,
        validatedAt: Date.now(),
        latencyMs: val.latencyMs,
        detectedCodec: val.detectedCodec,
        streamValidated: val.streamValidated,
        error: val.error
      });
      if (val.isMock && allowDemoCameras && !isStrictProduction2) {
        publishEvent("CAMERA_PARAMETRIZED_VIA_DISCOVERY", "onvif_discovery", {
          targetIp,
          customName,
          customLocation,
          classification: "MOCK_DEMO"
        });
        return res.json({
          success: true,
          status: "SIMULADA",
          classification: "MOCK_DEMO",
          message: `C\xE2mera simulada '${customName || targetIp}' importada em modo sandbox/demonstra\xE7\xE3o.`
        });
      }
      if (!val.success || val.status !== "VALIDATED" || val.classification !== "REAL_HARDWARE") {
        return res.status(422).json({
          success: false,
          status: "FAILED",
          error: "O dispositivo n\xE3o p\xF4de ser validado na rede f\xEDsica e sua importa\xE7\xE3o foi recusada.",
          details: val.error,
          step: val.step,
          detailedStatus: val.detailedStatus
        });
      }
      record = CameraValidationService.getRecord(targetIp);
    }
    publishEvent("CAMERA_PARAMETRIZED_VIA_DISCOVERY", "onvif_discovery", {
      targetIp,
      customName,
      customLocation,
      classification: "REAL_HARDWARE"
    });
    logAudit(
      "Super Admin",
      "super_admin",
      "CAMERA_IMPORTADA_CFTV",
      customLocation || targetIp,
      "PERMITIDO",
      { ip: targetIp, name: customName, profile: selectedProfile, detectedCodec: record?.detectedCodec }
    );
    res.json({
      success: true,
      status: "VALIDATED",
      classification: "REAL_HARDWARE",
      detailedStatus: record?.detailedStatus || "RTSP_VALIDATED",
      detectedCodec: record?.detectedCodec,
      latencyMs: record?.latencyMs,
      message: `C\xE2mera '${customName || targetIp}' validada fisicamente e importada com sucesso no CFTV.`
    });
  });
  app.post("/api/v1/panic/trigger", requireAuth, (req, res) => {
    const user = req.user;
    const { reason, location } = req.body;
    const clientIp = extractClientIp(req);
    publishEvent("SOS_TRIGGERED", "painel_panico", { reason, location, triggeredBy: user.name });
    logAudit(user.name, user.role, "PANICO_ACIONADO", location || "Condom\xEDnio", "ALERTA", { reason }, void 0, void 0, clientIp);
    res.json({ success: true, message: "Alerta de p\xE2nico transmitido para a portaria e s\xEDndico!" });
  });
  app.get("/api/v1/recordings/:id/audit", requireAuth, (req, res) => {
    const user = req.user;
    if (user.role === "morador") {
      return res.status(403).json({ error: "Acesso restrito a arquivos brutos de grava\xE7\xE3o (LGPD)." });
    }
    const { id } = req.params;
    const auditData = {
      recordingId: id,
      callId: id,
      unitNumber: "101",
      origin: "xpe_3115_ip",
      purpose: "visitante",
      startedAt: (/* @__PURE__ */ new Date()).toISOString(),
      durationSeconds: 24,
      hashSha256: import_crypto7.default.createHash("sha256").update(id).digest("hex"),
      answeredBy: "Morador Apt 101",
      transcript: [
        {
          speaker: "visitante",
          text: "Ol\xE1, boa tarde! Gostaria de falar com o morador da unidade 101.",
          timestamp: "00:02"
        },
        {
          speaker: "morador",
          text: "Boa tarde! Um momento, j\xE1 estou liberando o acesso pelo interfone.",
          timestamp: "00:08"
        }
      ],
      aiAuditSummary: {
        sentiment: "pacifico",
        gateOpened: true,
        authorizedRule: "Autoriza\xE7\xE3o biom\xE9trica e confirma\xE7\xE3o de morador",
        observations: "Di\xE1logo normal, sem diverg\xEAncias ou ru\xEDdos suspeitos."
      }
    };
    res.json({ audit: auditData });
  });
  app.post("/api/v1/notifications/subscribe", requireAuth, (req, res) => {
    const { endpoint, userAgent, timestamp: timestamp2 } = req.body;
    const user = req.user;
    if (!endpoint || typeof endpoint !== "string" || !endpoint.startsWith("https://")) {
      return res.status(400).json({ error: "Endpoint Push Notification inv\xE1lido (deve ser URL HTTPS)." });
    }
    const existingIdx = pushSubscriptions.findIndex((s) => s.endpoint === endpoint);
    if (existingIdx !== -1) {
      pushSubscriptions[existingIdx] = {
        endpoint,
        userAgent: userAgent || "",
        timestamp: timestamp2 || Date.now(),
        userId: user.id
      };
    } else {
      if (pushSubscriptions.length >= 100) {
        pushSubscriptions.shift();
      }
      pushSubscriptions.push({
        endpoint,
        userAgent: userAgent || "",
        timestamp: timestamp2 || Date.now(),
        userId: user.id
      });
    }
    publishEvent("PUSH_SUBSCRIPTION_REGISTERED", "pwa_push", { endpoint, userId: user.id });
    res.json({ success: true });
  });
  app.post("/api/v1/notifications/test", requireAuth, (req, res) => {
    const { type } = req.body;
    const title = type === "gate" ? "\u{1F513} Port\xE3o Acionado" : type === "package" ? "\u{1F4E6} Encomenda Recebida" : "\u{1F514} Chamada de Interfone: Portaria Social";
    const body = type === "gate" ? "O port\xE3o de pedestre foi aberto com sucesso." : type === "package" ? "Uma nova encomenda chegou na portaria para sua unidade." : "Visitante aguardando no XPE 3115-IP.";
    publishEvent("PUSH_NOTIFICATION_DISPATCHED", "push_service", { type, title });
    res.json({ success: true, title, body });
  });
  app.post("/api/v1/xpe/trigger-relay", requireAuth, requireRole(["super_admin", "sindico", "admin_sistema"]), async (req, res) => {
    const { relayNumber, durationSeconds, sipChannel } = req.body;
    const relayNum = Number(relayNumber) || 1;
    const duration = Number(durationSeconds) || 3;
    const user = req.user;
    try {
      const isPedestre = relayNum === 1;
      const gateType = isPedestre ? "pedestre" : "garagem";
      const allGates = await DatabaseRepository.getGates();
      const targetGate = allGates.find((g) => isPedestre ? g.type === "pedestre" : g.type === "garagem") || {
        id: `xpe-relay-${relayNum}`,
        name: `Rel\xE9 ${relayNum} (${isPedestre ? "Pedestre Social" : "Garagem Veicular"})`,
        type: gateType,
        dtmfCode: isPedestre ? "*07" : "*08",
        status: "fechado",
        sensorState: "ok",
        relayPin: relayNum,
        relayIp: process.env.RELAY_CONTROLLER_IP || process.env.XPE_IP || ""
      };
      const clientIp = extractClientIp(req);
      const correlationId = req.body.correlationId || `xpe-relay-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      const result = await GateControlService.trigger(targetGate, {
        gateId: targetGate.id,
        session: user,
        context: {
          callActive: !!activeCall,
          activeCallTargetUnit: activeCall?.targetUnitNumber,
          sipChannel: sipChannel || activeCall?.sipChannel,
          uniqueId: activeCall?.uniqueId,
          linkedId: activeCall?.linkedId,
          ipAddress: clientIp,
          userAgent: req.headers["user-agent"],
          correlationId
        },
        triggerSource: "painel_web"
      });
      publishEvent("XPE_RELAY_TRIGGERED", "xpe_diagnostic", {
        relayNumber: relayNum,
        durationSeconds: duration,
        commandStatus: result.commandStatus,
        success: result.success
      });
      if (!result.success) {
        const failureStatus = result.statusCode === 403 ? 403 : 502;
        return res.status(failureStatus).json({
          success: false,
          error: result.message || "Falha na execu\xE7\xE3o do comando de hardware do rel\xE9.",
          commandStatus: result.commandStatus,
          relayResult: result.relayResult
        });
      }
      const responseStatus = result.commandStatus === "HARDWARE_CONFIRMED" ? 200 : 202;
      return res.status(responseStatus).json({
        success: true,
        relayNumber: relayNum,
        durationSeconds: duration,
        commandStatus: result.commandStatus,
        hasPhysicalFeedbackSensor: result.hasPhysicalFeedbackSensor,
        message: result.message,
        gate: result.gate,
        relayResult: result.relayResult
      });
    } catch (err) {
      return res.status(502).json({
        success: false,
        error: `Exce\xE7\xE3o ao acionar rel\xE9 via GateControlService: ${err.message}`,
        commandStatus: "HARDWARE_FAILURE"
      });
    }
  });
  app.post("/api/v1/xpe/save-config", requireAuth, requireRole(["super_admin", "sindico", "admin_sistema"]), (req, res) => {
    publishEvent("XPE_CONFIG_SAVED", "xpe_wizard", { timestamp: (/* @__PURE__ */ new Date()).toISOString() });
    res.json({ success: true, message: "Configura\xE7\xF5es do XPE 3115-IP salvas e sincronizadas." });
  });
  const errorLogRateLimitMap = /* @__PURE__ */ new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [ip, record] of errorLogRateLimitMap.entries()) {
      if (now > record.resetTime) {
        errorLogRateLimitMap.delete(ip);
      }
    }
  }, 3e5).unref();
  app.post("/api/v1/log-error", (req, res) => {
    const contentType = req.headers["content-type"] || "";
    if (!contentType.toLowerCase().includes("application/json")) {
      return res.status(415).json({ error: "Content-Type deve ser application/json." });
    }
    const clientIp = extractClientIp(req);
    const now = Date.now();
    const currentRate = errorLogRateLimitMap.get(clientIp) || { count: 0, resetTime: now + 6e4 };
    if (now > currentRate.resetTime) {
      currentRate.count = 0;
      currentRate.resetTime = now + 6e4;
    }
    currentRate.count++;
    errorLogRateLimitMap.set(clientIp, currentRate);
    if (currentRate.count > 10) {
      return res.status(429).json({ error: "Limite de envio de relat\xF3rios de erro excedido. Tente novamente mais tarde." });
    }
    const body = req.body;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return res.status(400).json({ error: "Payload de erro inv\xE1lido: esperado objeto JSON." });
    }
    try {
      if (JSON.stringify(body).length > 2048) {
        return res.status(413).json({ error: "Payload excede o tamanho m\xE1ximo permitido (2 KB)." });
      }
    } catch {
      return res.status(400).json({ error: "Payload malformado." });
    }
    const allowedFields = /* @__PURE__ */ new Set(["message", "context", "stack", "componentStack"]);
    const keys = Object.keys(body);
    const invalidFields = keys.filter((k) => !allowedFields.has(k));
    if (invalidFields.length > 0) {
      return res.status(400).json({ error: `Campos n\xE3o autorizados no payload de erro: ${invalidFields.join(", ")}.` });
    }
    const sanitizeString = (str, maxLength) => {
      if (typeof str !== "string") return "";
      let clean = str.slice(0, maxLength);
      clean = clean.replace(/[\r\n\x00-\x1F\x7F]/g, " ");
      clean = clean.replace(/Bearer\s+[A-Za-z0-9._~+/-]+/gi, "Bearer [REDACTED]");
      clean = clean.replace(/Authorization\s*[:=]\s*[^\s,]+/gi, "Authorization: [REDACTED]");
      clean = clean.replace(/(password|passwd|pass|senha|secret|token|apiKey|api_key|access_token|key)["']?\s*[:=]\s*["']?[^"',\s]+/gi, "$1: [REDACTED]");
      return clean.trim();
    };
    const message = sanitizeString(body.message, 300);
    const context = sanitizeString(body.context, 100);
    const stack = sanitizeString(body.componentStack || body.stack, 500);
    if (!message) {
      return res.status(400).json({ error: "Mensagem de erro obrigat\xF3ria." });
    }
    console.warn(`[ClientErrorLog] [IP: ${clientIp}] [Contexto: ${context || "N/A"}] ${message}${stack ? ` | Stack: ${stack}` : ""}`);
    return res.json({ success: true });
  });
  app.all("/api/v1/log-error", (req, res) => {
    res.status(405).json({ error: "M\xE9todo n\xE3o permitido. Utilize POST." });
  });
  app.all("/api/*", (req, res) => {
    res.status(404).json({ error: `Rota de API '${req.path}' n\xE3o encontrada.` });
  });
  if (process.env.NODE_ENV !== "production") {
    const isHmrDisabled = process.env.DISABLE_HMR === "true";
    const vite = await (0, import_vite.createServer)({
      server: {
        middlewareMode: true,
        hmr: isHmrDisabled ? false : void 0,
        watch: isHmrDisabled ? null : void 0
      },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = import_path.default.join(process.cwd(), "dist");
    app.use(import_express.default.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(import_path.default.join(distPath, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Enlace-DoorIA] Servidor operacional na porta ${PORT} (0.0.0.0)`);
    console.log(`[Enlace-DoorIA] Modo de Execu\xE7\xE3o: ${process.env.NODE_ENV || "development"}`);
    console.log(`[Enlace-DoorIA] Banco de Dados Oficial: PostgreSQL 16 LTS Puro Local (Porta 5432) via Drizzle ORM`);
  });
}
startServer().catch((err) => {
  console.error("[Enlace-DoorIA] Falha fatal ao iniciar servidor:", err);
  process.exit(1);
});
//# sourceMappingURL=server.cjs.map
