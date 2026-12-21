"""Disputa pelo mesmo chamado (pendencias.md P-052): duas transações de verdade ao mesmo tempo.

Sem a trava da linha (`RepositorioPostgres.travar_chamado`), os dois técnicos leem "pendente", o
segundo espera o primeiro gravar e grava por cima: vira responsável e o histórico ganha dois
"assumido". Com a trava, o segundo espera, lê o chamado já iniciado e recebe CHAMADO_JA_INICIADO.

Pulado sem banco — ver ajuda.py. Roda no job "banco" do CI.
"""

from __future__ import annotations

import asyncio
import os

import asyncpg
import pytest

from app.auth import UsuarioAutenticado, criar_verificador
from app.config import obter_settings
from app.db import Banco
from app.erros.catalogo import ErroApp
from app.repositorios.base import ChamadoLinha
from app.repositorios.postgres import RepositorioPostgres
from app.servicos.chamados import executar_acao

from .ajuda import ANA, RAFAEL, SO_COM_BANCO, entrar

pytestmark = SO_COM_BANCO

ESPERA_MAXIMA = 10  # segundos


def usuario(email: str) -> UsuarioAutenticado:
    claims = criar_verificador(obter_settings()).verificar(entrar(email))
    return UsuarioAutenticado(id=str(claims["sub"]), email=claims.get("email"), claims=claims)


@pytest.fixture
async def conn():
    c = await asyncpg.connect(os.environ["DATABASE_URL"], statement_cache_size=0)
    yield c
    await c.close()


@pytest.fixture
async def banco():
    b = Banco()
    await b.conectar(os.environ["DATABASE_URL"])
    yield b
    await b.fechar()


async def novo_chamado(conn: asyncpg.Connection) -> int:
    return await conn.fetchval(
        """insert into public.chamados (titulo, categoria_id, solicitante_id)
           values ('Teste de concorrência', (select id from public.categorias where nome = 'Outros'), $1)
           returning id""",
        ANA,
    )


async def esperar_alguem_bloqueado(conn: asyncpg.Connection) -> None:
    """Espera uma transação da API ficar parada esperando a trava de outra (wait_event 'Lock')."""
    for _ in range(ESPERA_MAXIMA * 20):
        if await conn.fetchval(
            """select exists (
                 select 1 from pg_stat_activity
                  where wait_event_type = 'Lock' and pid <> pg_backend_pid()
                    and datname = current_database())"""
        ):
            return
        await asyncio.sleep(0.05)
    raise AssertionError("o segundo técnico não chegou a esperar a transação do primeiro")


async def test_dois_tecnicos_iniciam_juntos_so_um_fica_com_o_chamado(conn, banco):
    rafael, thiago = usuario("tec@teste.local"), usuario("thiago@teste.local")
    n = await novo_chamado(conn)
    gravou = asyncio.Event()
    liberar = asyncio.Event()

    async def rafael_inicia() -> ChamadoLinha:
        # Grava e SEGURA a transação aberta até o Thiago também ter clicado em Iniciar.
        async with banco.transacao(rafael) as t:
            chamado = await executar_acao(RepositorioPostgres(t), n, "assumir")
            gravou.set()
            await asyncio.wait_for(liberar.wait(), ESPERA_MAXIMA)
            return chamado

    async def thiago_inicia() -> ChamadoLinha:
        async with banco.transacao(thiago) as t:
            return await executar_acao(RepositorioPostgres(t), n, "assumir")

    primeiro = asyncio.create_task(rafael_inicia())
    await asyncio.wait_for(gravou.wait(), ESPERA_MAXIMA)
    segundo = asyncio.create_task(thiago_inicia())
    try:
        # O Thiago tem de esperar a transação do Rafael (na trava ou no update).
        await esperar_alguem_bloqueado(conn)
    finally:
        liberar.set()
    resultado_rafael, resultado_thiago = await asyncio.gather(
        primeiro, segundo, return_exceptions=True
    )

    assert isinstance(resultado_rafael, ChamadoLinha), resultado_rafael
    assert resultado_rafael.responsavel_id == RAFAEL
    assert isinstance(resultado_thiago, ErroApp), (
        f"o segundo técnico também iniciou: {resultado_thiago!r}"
    )
    assert resultado_thiago.codigo == "CHAMADO_JA_INICIADO"

    linha = await conn.fetchrow(
        "select status::text, responsavel_id::text from public.chamados where id = $1", n
    )
    assert (linha["status"], linha["responsavel_id"]) == ("em_andamento", RAFAEL)
    assumidos = await conn.fetchval(
        "select count(*) from public.historico where chamado_id = $1 and acao = 'assumido'", n
    )
    assert assumidos == 1
    avisos = await conn.fetchval(
        "select count(*) from public.notificacoes where chamado_id = $1 and tipo = 'chamado_assumido'",
        n,
    )
    assert avisos == 1
