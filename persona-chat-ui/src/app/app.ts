import { Component, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PersonaChatService, MensagemHistorico } from './persona-chat.service';

interface ItemChat {
  role: 'user' | 'assistant';
  content: string;
}

@Component({
  selector: 'app-root',
  imports: [FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements OnInit {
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