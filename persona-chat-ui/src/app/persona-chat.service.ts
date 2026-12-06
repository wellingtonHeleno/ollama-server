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

export interface StreamEvento {
  type: 'meta' | 'token' | 'error' | 'done';
  assistente?: string;
  modelo?: string;
  content?: string;
  detail?: string;
}

@Injectable({
  providedIn: 'root',
})
export class PersonaChatService {
  private readonly baseUrl = '/persona-api';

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

  async enviarPerguntaStream(
    mensagem: string,
    historico: MensagemHistorico[],
    onEvento: (evento: StreamEvento) => void
  ): Promise<void> {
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

    if (!resp.body) {
      throw new Error('Resposta sem corpo de stream.');
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const linhas = buffer.split('\n');
      buffer = linhas.pop() ?? '';

      for (const linha of linhas) {
        const limpa = linha.trim();
        if (!limpa) continue;
        onEvento(JSON.parse(limpa) as StreamEvento);
      }
    }

    if (buffer.trim()) {
      onEvento(JSON.parse(buffer.trim()) as StreamEvento);
    }
  }
}