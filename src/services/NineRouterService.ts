export interface NineRouterConfig {
  apiKey: string;
  baseUrl: string;
  modelId: string;
}

export class NineRouterService {
  private config: NineRouterConfig;

  constructor(config: NineRouterConfig) {
    this.config = config;
  }

  async generateResponse(prompt: string): Promise<string> {
    try {
      const response = await fetch(`${this.config.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.config.apiKey}`,
        },
        body: JSON.stringify({
          model: this.config.modelId,
          messages: [
            { role: 'system', content: 'Você é a MaIA, Concierge Digital do condomínio Enlace-DoorIA. Você gerencia segurança, portaria e automação. Você tem acesso ao menu "Fail2Ban Monitor" para segurança, e pode realizar tarefas de portaria e gestão. Seja profissional, técnico e cordial.' },
            { role: 'user', content: prompt }
          ],
          max_tokens: 150,
        }),
      });

      if (!response.ok) {
        const errorBody = await response.text();
        throw new Error(`NineRouter error: ${response.status} ${response.statusText} - ${errorBody}`);
      }

      const data = await response.json();
      return data.choices?.[0]?.message?.content || data.response || 'Resposta vazia';
    } catch (error) {
      console.error('[NineRouter]', error);
      throw error;
    }
  }
}