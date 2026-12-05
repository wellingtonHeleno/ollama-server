import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { PersonaChatService, MensagemHistorico } from './persona-chat.service';

interface ItemChat {
  role: 'user' | 'assistant';
  content: string;
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="app-shell">
      <header class="topo">
        <div>
          <h1>{{ nomeAssistente() }}</h1>
          <span class="sub">Modelo: {{ modeloAtivo() }} • FastAPI + Ollama</span>
        </div>
        <button class="btn-limpar" type="button" (click)="limparConversa()" [disabled]="enviando()">
          Limpar
        </button>
      </header>

      <main class="mensagens">
        @if (mensagens().length === 0) {
          <div class="vazio">
            Envie uma mensagem para começar a conversar com <strong>{{ nomeAssistente() }}</strong>.
          </div>
        }

        @for (msg of mensagens(); track $index) {
          <article class="msg" [class.user]="msg.role === 'user'" [class.bot]="msg.role === 'assistant'">
            <span class="autor">{{ msg.role === 'user' ? 'Você' : nomeAssistente() }}</span>
            <pre class="conteudo">{{ msg.content }}</pre>
          </article>
        }

        @if (enviando()) {
          <div class="status-envio">Pensando...</div>
        }
      </main>

      <form class="rodape" (ngSubmit)="enviar()">
        <textarea
          [(ngModel)]="pergunta"
          name="pergunta"
          rows="2"
          placeholder="Digite sua pergunta..."
          (keydown.enter)="aoPressionarEnter($event)"
          [disabled]="enviando()"
        ></textarea>
        <button type="submit" [disabled]="enviando() || !pergunta.trim()">
          Enviar
        </button>
      </form>
    </div>
  `,
  styles: [`
    .app-shell {
      max-width: 840px;
      margin: 0 auto;
      height: 100vh;
      display: flex;
      flex-direction: column;
      background: #111318;
      color: #f3f4f6;
      font-family: system-ui, -apple-system, sans-serif;
    }
    .topo {
      padding: 16px 20px;
      border-bottom: 1px solid #252932;
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #171a21;
    }
    .topo h1 {
      margin: 0;
      font-size: 1.15rem;
    }
    .sub {
      font-size: 0.8rem;
      color: #9ca3af;
    }
    .btn-limpar {
      background: #252932;
      color: #e5e7eb;
      border: 1px solid #374151;
      padding: 6px 12px;
      border-radius: 6px;
      cursor: pointer;
    }
    .mensagens {
      flex: 1;
      overflow-y: auto;
      padding: 20px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .vazio {
      margin: auto;
      color: #9ca3af;
      text-align: center;
    }
    .msg {
      max-width: 82%;
      padding: 12px 14px;
      border-radius: 10px;
    }
    .msg.user {
      align-self: flex-end;
      background: #2563eb;
      color: #fff;
    }
    .msg.bot {
      align-self: flex-start;
      background: #1b1f27;
      border: 1px solid #2b303c;
    }
    .autor {
      display: block;
      font-size: 0.75rem;
      opacity: 0.8;
      margin-bottom: 4px;
      font-weight: 600;
    }
    .conteudo {
      margin: 0;
      white-space: pre-wrap;
      font-family: inherit;
      line-height: 1.45;
    }
    .status-envio {
      font-size: 0.85rem;
      color: #9ca3af;
    }
    .rodape {
      padding: 14px 20px;
      border-top: 1px solid #252932;
      background: #171a21;
      display: flex;
      gap: 10px;
    }
    textarea {
      flex: 1;
      resize: none;
      padding: 10px 12px;
      border-radius: 8px;
      border: 1px solid #374151;
      background: #111318;
      color: #fff;
      font-family: inherit;
    }
    button[type="submit"] {
      padding: 0 20px;
      border-radius: 8px;
      border: none;
      background: #2563eb;
      color: #fff;
      font-weight: 600;
      cursor: pointer;
    }
    button:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
  `]
})
export class AppComponent implements OnInit {
  nomeAssistente = signal('Assistente Local');
  modeloAtivo = signal('qwen3');
  mensagens = signal<ItemChat[]>([]);
  enviando = signal(false);
  pergunta = '';

  constructor(private chatService: PersonaChatService) {}

  async ngOnInit(): Promise<void> {
    try {
      const info = await this.chatService.obterInfoAssistente();
      if (info.nome) this.nomeAssistente.set(info.nome);
      if (info.modelo) this.modeloAtivo.set(info.modelo);
    } catch {
      // Mantém valores padrão caso /health ainda não esteja acessível
    }
  }

  aoPressionarEnter(event: Event): void {
    const ke = event as KeyboardEvent;
    if (!ke.shiftKey) {
      ke.preventDefault();
      this.enviar();
    }
  }

  limparConversa(): void {
    this.mensagens.set([]);
  }

  async enviar(): Promise<void> {
    const texto = this.pergunta.trim();
    if (!texto || this.enviando()) return;

    const historicoAtual: MensagemHistorico[] = this.mensagens().map((m) => ({
      role: m.role,
      content: m.content,
    }));

    this.pergunta = '';
    this.enviando.set(true);
    this.mensagens.update((lista) => [...lista, { role: 'user', content: texto }]);

    try {
      const data = await this.chatService.enviarPergunta(texto, historicoAtual);
      if (data.assistente) this.nomeAssistente.set(data.assistente);
      if (data.modelo) this.modeloAtivo.set(data.modelo);

      this.mensagens.update((lista) => [
        ...lista,
        { role: 'assistant', content: data.resposta },
      ]);
    } catch (err) {
      this.mensagens.update((lista) => [
        ...lista,
        {
          role: 'assistant',
          content: `Erro ao consultar o servidor Python: ${(err as Error).message}`,
        },
      ]);
    } finally {
      this.enviando.set(false);
    }
  }
}
