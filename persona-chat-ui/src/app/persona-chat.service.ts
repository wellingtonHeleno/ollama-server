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

    const processarBuffer = (flushFinal = false) => {
      let inicio = -1;
      let profundidade = 0;
      let emString = false;
      let escape = false;
      let ultimoFim = -1;

      for (let i = 0; i < buffer.length; i++) {
        const ch = buffer[i];

        if (escape) {
          escape = false;
          continue;
        }

        if (ch === '\\' && emString) {
          escape = true;
          continue;
        }

        if (ch === '"') {
          emString = !emString;
          continue;
        }

        if (emString) continue;

        if (ch === '{') {
          if (profundidade === 0) inicio = i;
          profundidade++;
        } else if (ch === '}') {
          if (profundidade > 0) {
            profundidade--;
            if (profundidade === 0 && inicio !== -1) {
              const fatia = buffer.slice(inicio, i + 1);
              onEvento(JSON.parse(fatia) as StreamEvento);
              ultimoFim = i + 1;
              inicio = -1;
            }
          }
        }
      }

      if (ultimoFim !== -1) {
        buffer = buffer.slice(ultimoFim).replace(/^\s+/, '');
      } else if (flushFinal && buffer.trim()) {
        onEvento(JSON.parse(buffer.trim()) as StreamEvento);
        buffer = '';
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      processarBuffer(false);
    }

    buffer += decoder.decode();
    processarBuffer(true);
  }
}