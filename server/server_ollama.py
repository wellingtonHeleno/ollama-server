import json
from pathlib import Path
from typing import Any

import httpx
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from fastapi.responses import StreamingResponse

CONFIG_PATH = Path(__file__).parent / "personalidade.json"


def carregar_config() -> dict[str, Any]:
    with CONFIG_PATH.open("r", encoding="utf-8") as f:
        return json.load(f)


def salvar_config(dados: dict[str, Any]) -> None:
    with CONFIG_PATH.open("w", encoding="utf-8") as f:
        json.dump(dados, f, ensure_ascii=False, indent=2)


class Mensagem(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    mensagem: str
    historico: list[Mensagem] = []


class ConfigUpdate(BaseModel):
    nome: str | None = None
    modelo: str | None = None
    ollama_url: str | None = None
    system_prompt: str | None = None
    parametros: dict[str, Any] | None = None
    think: bool | None = None


app = FastAPI(title="Ollama Persona Server")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict[str, Any]:
    cfg = carregar_config()
    return {"status": "ok", "nome": cfg.get("nome"), "modelo": cfg.get("modelo")}


@app.get("/config")
def obter_config() -> dict[str, Any]:
    return carregar_config()


@app.put("/config")
def atualizar_config(payload: ConfigUpdate) -> dict[str, Any]:
    cfg = carregar_config()
    if payload.nome is not None:
        cfg["nome"] = payload.nome
    if payload.modelo is not None:
        cfg["modelo"] = payload.modelo
    if payload.ollama_url is not None:
        cfg["ollama_url"] = payload.ollama_url
    if payload.system_prompt is not None:
        cfg["system_prompt"] = payload.system_prompt
    if payload.parametros is not None:
        cfg["parametros"] = {**cfg.get("parametros", {}), **payload.parametros}
    if payload.think is not None:
        cfg["think"] = payload.think

    salvar_config(cfg)
    return cfg


@app.post("/chat")
async def chat(req: ChatRequest) -> StreamingResponse:
    cfg = carregar_config()
    ollama_url = cfg["ollama_url"].rstrip("/")
    modelo = cfg["modelo"]
    nome_assistente = cfg.get("nome", "Assistente Local")

    mensagens_api: list[dict[str, str]] = [
        {"role": "system", "content": cfg["system_prompt"]}
    ]
    for item in req.historico:
        mensagens_api.append({"role": item.role, "content": item.content})
    mensagens_api.append({"role": "user", "content": req.mensagem})

    body: dict[str, Any] = {
        "model": modelo,
        "messages": mensagens_api,
        "stream": True,
        "think": cfg.get("think", False),
        "options": cfg.get("parametros", {}),
    }

    async def gerar_stream():
        meta = json.dumps(
            {"type": "meta", "assistente": nome_assistente, "modelo": modelo},
            ensure_ascii=False,
        )
        yield f"{meta}\n"

        try:
            async with httpx.AsyncClient(timeout=300.0) as client:
                async with client.stream("POST", f"{ollama_url}/api/chat", json=body) as resp:
                    resp.raise_for_status()
                    async for linha in resp.aiter_lines():
                        if not linha.strip():
                            continue
                        chunk = json.loads(linha)
                        conteudo = chunk.get("message", {}).get("content", "")
                        if conteudo:
                            evento = json.dumps(
                                {"type": "token", "content": conteudo},
                                ensure_ascii=False,
                            )
                            yield f"{evento}\n"
                        if chunk.get("done"):
                            break
        except httpx.HTTPError as exc:
            detalhe = repr(exc) or exc.__class__.__name__
            erro = json.dumps(
                {
                    "type": "error",
                    "detail": f"Erro ao falar com o Ollama ({ollama_url}): {detalhe}",
                },
                ensure_ascii=False,
            )
            yield f"{erro}\n"
            return

        yield f'{json.dumps({"type": "done"})}\n'

    return StreamingResponse(
        gerar_stream(),
        media_type="application/x-ndjson",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )