export interface Fail2BanJail {
  name: string;
  enabled: boolean;
  count: number;
  failed: string;
  banned: string;
  lastAttacked: string | null;
}

export interface Fail2BanBanList {
  IP: string;
  jail: string;
  added: string;
  expires: string | null;
}

export class Fail2BanService {
  private readonly jailPaths: Record<string, string> = {
    asterisk: '/var/log/asterisk/messages',
    sshd: '/var/log/auth.log',
  };

  async listJails(): Promise<Fail2BanJail[]> {
    const jails: Fail2BanJail[] = [];
    const fs = await import('fs');
    const os = await import('os');

    for (const jailName of Object.keys(this.jailPaths)) {
      try {
        const jail = await this.getJailInfo(jailName);
        jails.push(jail);
      } catch {
        jails.push({
          name: jailName,
          enabled: false,
          count: 0,
          failed: '0',
          banned: '0',
          lastAttacked: null,
        });
      }
    }

    return jails;
  }

  async getJailInfo(jailName: string): Promise<Fail2BanJail> {
    const exec = (await import('child_process')).execSync;
    const result = exec(`fail2ban-client status ${jailName}`, { encoding: 'utf8' } || '');
    const lines = result.split('\n');
    let failed = '0';
    let banned = '0';
    let lastAttacked: string | null = null;

    for (const line of lines) {
      if (line.includes('Failed')) failed = line;
      if (line.includes('Banned')) banned = line;
    }

    return {
      name: jailName,
      enabled: true,
      count: parseInt(banned) || 0,
      failed,
      banned,
      lastAttacked,
    };
  }

  async banIP(ip: string, jail: string, duration: number = 3600): Promise<boolean> {
    const exec = (await import('child_process')).execSync;
    try {
      exec(`fail2ban-client set ${jail} banip ${ip}`, { encoding: 'utf8' });
      return true;
    } catch {
      return false;
    }
  }

  async unbanIP(ip: string, jail: string): Promise<boolean> {
    const exec = (await import('child_process')).execSync;
    try {
      exec(`fail2ban-client set ${jail} unbanip ${ip}`, { encoding: 'utf8' });
      return true;
    } catch {
      return false;
    }
  }
}