import { Injectable } from '@angular/core';

export interface MensagemHistorico {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatResponse {
  assistente: string;
  modelo: string;
  resposta: string;
}

export interface HealthResponse {
  status: string;
  nome: string;
  modelo: string;
}

@Injectable({
  providedIn: 'root',
})
export class PersonaChatService {
  // Ajuste para o IP/porta do FastAPI ou rota do Nginx (ex.: '/persona-api')
  private readonly baseUrl = 'http://SEU_IP_DO_SERVIDOR:8001';

  async obterInfoAssistente(): Promise<HealthResponse> {
    const resp = await fetch(`${this.baseUrl}/health`);
    if (!resp.ok) {
      throw new Error(`Falha ao consultar /health (${resp.status})`);
    }
    return resp.json();
  }

  async enviarPergunta(
    mensagem: string,
    historico: MensagemHistorico[]
  ): Promise<ChatResponse> {
    const resp = await fetch(`${this.baseUrl}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mensagem,
        historico,
      }),
    });

    if (!resp.ok) {
      const erroTexto = await resp.text();
      throw new Error(`Erro no /chat (${resp.status}): ${erroTexto}`);
    }

    return resp.json();
  }
}
