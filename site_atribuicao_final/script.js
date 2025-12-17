// Chaves no localStorage
const STORAGE_ATRIB = "atribuicaoAtual";
const STORAGE_LISTA = "atribuicaoListaProfessores";
const STORAGE_CONFIG = "atribuicaoConfig";
const STORAGE_ALMOCO = "atribuicaoAlmoco";

// Utilitários de armazenamento
function getListaProfessores() {
  const raw = localStorage.getItem(STORAGE_LISTA);
  if (!raw) return [];
  try {
    const lista = JSON.parse(raw);
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

function setListaProfessores(lista) {
  localStorage.setItem(STORAGE_LISTA, JSON.stringify(lista));
}

function getConfig() {
  const raw = localStorage.getItem(STORAGE_CONFIG);
  if (!raw) return { duracaoPadraoMinutos: 10, horaInicioBase: "08:00" };
  try {
    const cfg = JSON.parse(raw);
    if (typeof cfg.duracaoPadraoMinutos !== "number") {
      cfg.duracaoPadraoMinutos = 10;
    }
    if (!cfg.horaInicioBase) {
      cfg.horaInicioBase = "08:00";
    }
    return cfg;
  } catch {
    return { duracaoPadraoMinutos: 10, horaInicioBase: "08:00" };
  }
}

function setConfig(cfg) {
  localStorage.setItem(STORAGE_CONFIG, JSON.stringify(cfg));
}

function getAtribuicaoAtual() {
  const raw = localStorage.getItem(STORAGE_ATRIB);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function setAlmocoAtivo(ativo) {
  localStorage.setItem(STORAGE_ALMOCO, ativo ? "1" : "0");
}

function isAlmocoAtivo() {
  return localStorage.getItem(STORAGE_ALMOCO) === "1";
}

// Retorna timestamp (ms) do dia de hoje às 08:00
function getBaseHora8() {
  const cfg = getConfig();
  const hoje = new Date();
  const [hStr, mStr] = (cfg.horaInicioBase || "08:00").split(":");
  hoje.setHours(parseInt(hStr, 10) || 8, parseInt(mStr, 10) || 0, 0, 0);
  return hoje.getTime();
}

// Inicia atendimento
function iniciarAtribuicao(nomeProfessor, duracaoMinutos, indiceLista = null) {
  const agora = Date.now();
  const dados = {
    nome: nomeProfessor,
    inicio: agora,
    duracaoMinutos,
    ativo: true,
    indiceLista // pode ser null se não vier da fila
  };
  localStorage.setItem(STORAGE_ATRIB, JSON.stringify(dados));
}

// Encerra atendimento atual
function encerrarAtribuicao() {
  const atual = getAtribuicaoAtual();
  if (!atual) return;
  atual.ativo = false;
  localStorage.setItem(STORAGE_ATRIB, JSON.stringify(atual));
}

// Formata mm:ss
function formatarTempo(ms) {
  if (ms < 0) ms = 0;
  const totalSeg = Math.floor(ms / 1000);
  const min = Math.floor(totalSeg / 60);
  const seg = totalSeg % 60;
  return `${String(min).padStart(2, "0")}:${String(seg).padStart(2, "0")}`;
}

// Formata horário HH:MM
function formatarHora(date) {
  return date.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit"
  });
}

// Calcula previsão de horários para toda a fila
function calcularPrevisoes() {
  const lista = getListaProfessores();
  const cfg = getConfig();
  const atrib = getAtribuicaoAtual();
  const agora = Date.now();
  const durMs = (cfg?.duracaoPadraoMinutos || 10) * 60000;
  const base8 = getBaseHora8();
  const almoco = isAlmocoAtivo();

  const previsoes = [];

  if (lista.length === 0) return previsoes;

  let indiceAtual =
    atrib && typeof atrib.indiceLista === "number" ? atrib.indiceLista : -1;
  const emAtendimento = atrib && atrib.ativo && typeof atrib.indiceLista === "number";

  for (let i = 0; i < lista.length; i++) {
    const nome = lista[i];
    let status;
    let inicioPrevisto = null;

    if (indiceAtual === -1) {
      // Ninguém da lista iniciou ainda: todo mundo na fila
      status = "Na fila";
      const startMs = base8 + durMs * i;
      inicioPrevisto = new Date(startMs);
    } else {
      if (i < indiceAtual) {
        status = "Atendido";
      } else if (i === indiceAtual) {
        if (emAtendimento) {
          status = "Em atendimento";
          inicioPrevisto = new Date(atrib.inicio);
        } else {
          status = "Atendido";
        }
      } else {
        status = "Na fila";
        let startMs;
        if (emAtendimento) {
          const offset = i - indiceAtual;
          startMs = atrib.inicio + durMs * offset;
        } else {
          const offset = i - (indiceAtual + 1);
          // Se já acabou um atendimento e não iniciou o próximo ainda,
          // usamos o horário atual como base.
          startMs = agora + durMs * offset;
        }
        inicioPrevisto = new Date(startMs);
      }
    }

    // Se estiver em horário de almoço, apenas marcamos no status
    if (almoco && status === "Na fila") {
      status = "Na fila (após almoço)";
    }

    previsoes.push({
      indice: i,
      nome,
      status,
      inicioPrevisto
    });
  }

  return previsoes;
}

// Atualiza tabela de previsão na página de controle
function atualizarTabelaPrevisaoControle() {
  const tbody = document.getElementById("tabela-previsao-corpo");
  if (!tbody) return;

  const previsoes = calcularPrevisoes();
  if (previsoes.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="4">Nenhuma lista de professores cadastrada.</td></tr>';
    return;
  }

  const linhas = previsoes
    .map((p) => {
      const horario =
        p.inicioPrevisto != null ? formatarHora(p.inicioPrevisto) : "-";
      return `<tr>
        <td>${p.indice + 1}</td>
        <td>${p.nome}</td>
        <td>${p.status}</td>
        <td>${horario}</td>
      </tr>`;
    })
    .join("");

  tbody.innerHTML = linhas;
}

// Atualiza tabela de previsão na página de painel (consulta)
function atualizarTabelaPrevisaoPainel() {
  const tbody = document.getElementById("tabela-previsao-painel-corpo");
  if (!tbody) return;

  const previsoes = calcularPrevisoes();
  if (previsoes.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="3">Nenhuma lista de professores cadastrada.</td></tr>';
    return;
  }

  const linhas = previsoes
    .map((p) => {
      const horario =
        p.inicioPrevisto != null ? formatarHora(p.inicioPrevisto) : "-";
      return `<tr>
        <td>${p.indice + 1}</td>
        <td>${p.nome}</td>
        <td>${horario}</td>
      </tr>`;
    })
    .join("");

  tbody.innerHTML = linhas;
}

// Atualiza painel de consulta (index.html)
function atualizarPainelConsulta() {
  const nomeEl = document.getElementById("painel-nome");
  const tempoEl = document.getElementById("painel-tempo-decorrido");
  const statusEl = document.getElementById("painel-status");
  const proxNomeEl = document.getElementById("painel-proximo-nome");
  const proxHoraEl = document.getElementById("painel-proximo-horario");

  if (!nomeEl || !tempoEl || !statusEl || !proxNomeEl || !proxHoraEl) return;

  const almoco = isAlmocoAtivo();
  const atrib = getAtribuicaoAtual();

  if (almoco) {
    nomeEl.textContent = "Intervalo para almoço";
    tempoEl.textContent = "--:--";
    statusEl.textContent = "Atribuição pausada para almoço.";
  } else if (!atrib || !atrib.ativo) {
    nomeEl.textContent = "Nenhum professor em atendimento";
    tempoEl.textContent = "--:--";
    statusEl.textContent = "Aguardando início da atribuição...";
  } else {
    nomeEl.textContent = atrib.nome;
    const agora = Date.now();
    const decorridoMs = agora - atrib.inicio;
    tempoEl.textContent = formatarTempo(decorridoMs);
    statusEl.textContent = "Em atendimento";
  }

  const previsoes = calcularPrevisoes();
  const proximo = previsoes.find((p) => p.status.startsWith("Na fila"));

  if (proximo) {
    proxNomeEl.textContent = proximo.nome;
    proxHoraEl.textContent = proximo.inicioPrevisto
      ? formatarHora(proximo.inicioPrevisto)
      : "--:--";
  } else {
    proxNomeEl.textContent = "---";
    proxHoraEl.textContent = "--:--";
  }

  // Atualiza tabela de previsão no painel
  atualizarTabelaPrevisaoPainel();
}

// Atualiza painel de controle (controle.html)
function atualizarPainelControle() {
  const nomeAtualEl = document.getElementById("controle-nome-atual");
  const tempoEl = document.getElementById("controle-tempo-decorrido");
  const estadoEl = document.getElementById("controle-estado");

  if (!nomeAtualEl || !tempoEl || !estadoEl) return;

  const almoco = isAlmocoAtivo();
  const atrib = getAtribuicaoAtual();

  if (almoco) {
    nomeAtualEl.textContent = "Intervalo para almoço";
    tempoEl.textContent = "--:--";
    estadoEl.textContent =
      "Atribuição pausada. Clique novamente em 'Horário de almoço' para retomar.";
    return;
  }

  if (!atrib || !atrib.ativo) {
    nomeAtualEl.textContent = "Nenhum professor em atendimento";
    tempoEl.textContent = "--:--";
    estadoEl.textContent = "Livre para iniciar novo atendimento.";
  } else {
    nomeAtualEl.textContent = atrib.nome;
    const agora = Date.now();
    const decorridoMs = agora - atrib.inicio;
    tempoEl.textContent = formatarTempo(decorridoMs);

    const cfg = getConfig();
    const durMs = (cfg?.duracaoPadraoMinutos || 10) * 60000;
    const restanteMs = atrib.inicio + durMs - agora;

    if (restanteMs <= 0) {
      estadoEl.textContent =
        "Tempo estimado esgotado. Você pode encerrar e chamar o próximo.";
    } else {
      estadoEl.textContent = `Tempo restante estimado: ${formatarTempo(
        restanteMs
      )}`;
    }
  }
}

// Chama o próximo professor da fila
function chamarProximoDaFila() {
  if (isAlmocoAtivo()) {
    alert("Estamos em horário de almoço. Retome a atribuição antes de chamar o próximo.");
    return;
  }

  const lista = getListaProfessores();
  if (!lista || lista.length === 0) {
    alert("Cadastre a lista de professores antes de chamar o próximo.");
    return;
  }

  const cfg = getConfig();
  const atrib = getAtribuicaoAtual();

  let indiceAtual =
    atrib && typeof atrib.indiceLista === "number" ? atrib.indiceLista : -1;

  if (atrib && atrib.ativo) {
    const confirma = confirm(
      "Já existe um professor em atendimento. Deseja encerrar e chamar o próximo da fila?"
    );
    if (!confirma) return;
  }

  const proximoIndice = indiceAtual + 1;

  if (proximoIndice >= lista.length) {
    alert("Todos os professores da lista já foram atendidos.");
    encerrarAtribuicao();
    atualizarPainelControle();
    atualizarTabelaPrevisaoControle();
    atualizarPainelConsulta();
    return;
  }

  const nomeProximo = lista[proximoIndice];
  iniciarAtribuicao(nomeProximo, cfg.duracaoPadraoMinutos, proximoIndice);

  atualizarPainelControle();
  atualizarTabelaPrevisaoControle();
  atualizarPainelConsulta();
}

// Leitura de PDF usando PDF.js e criação da fila
async function extrairTextoDoPdf(file) {
  if (!window.pdfjsLib) {
    alert(
      "Biblioteca PDF.js não carregada. Verifique sua conexão com a internet para usar o recurso de leitura de PDF."
    );
    throw new Error("pdfjsLib não disponível");
  }

  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  let linhasTotais = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const textContent = await page.getTextContent();
    let currentLine = "";
    let lastY = null;

    textContent.items.forEach((item) => {
      const y = item.transform[5];
      if (lastY === null) {
        lastY = y;
      }
      // Se mudou de linha (tolerância)
      if (Math.abs(y - lastY) > 5) {
        if (currentLine.trim()) {
          linhasTotais.push(currentLine.trim());
        }
        currentLine = item.str;
        lastY = y;
      } else {
        currentLine += " " + item.str;
      }
    });

    if (currentLine.trim()) {
      linhasTotais.push(currentLine.trim());
    }
  }

  return linhasTotais;
}

// A partir das linhas do PDF, extrai "nome + titulação" mantendo a ordem
function montarListaAPartirDasLinhasPdf(linhas) {
  const resultado = [];

  for (const linha of linhas) {
    // Procuramos linhas que começam com "nº matrícula ..."
    const matchInicio = linha.match(/^(\d+º)\s+(\d+)\s+(.+)$/);
    if (!matchInicio) continue;

    // Removemos "posição" e "matrícula"
    const resto = matchInicio[3];

    // Procuramos o marcador " IND " ou " DET " que vem depois de nome + titulação
    let idx = resto.lastIndexOf(" IND ");
    if (idx === -1) {
      idx = resto.lastIndexOf(" DET ");
    }
    if (idx === -1) {
      continue; // não conseguimos separar, pulamos
    }

    const nomeETitulacao = resto.slice(0, idx).trim();

    if (nomeETitulacao && !resultado.includes(nomeETitulacao)) {
      resultado.push(nomeETitulacao);
    }
  }

  return resultado;
}

// Inicialização
document.addEventListener("DOMContentLoaded", () => {
  const body = document.body;

  if (body.classList.contains("pagina-consulta")) {
    atualizarPainelConsulta();
    setInterval(atualizarPainelConsulta, 1000);
  }

  if (body.classList.contains("pagina-controle")) {
    const textareaLista = document.getElementById("lista-professores");
    const inputDuracao = document.getElementById("duracao-padrao");
    const btnSalvarLista = document.getElementById("btn-salvar-lista");
    const btnProximo = document.getElementById("btn-proximo");
    const btnEncerrar = document.getElementById("btn-encerrar");
    const btnReiniciar = document.getElementById("btn-reiniciar");
    const inputPdf = document.getElementById("upload-pdf");
    const btnCarregarPdf = document.getElementById("btn-carregar-pdf");
    const btnAlmoco = document.getElementById("btn-almoco");

    // Carrega dados existentes
    const lista = getListaProfessores();
    if (lista.length > 0 && textareaLista) {
      textareaLista.value = lista.join("\n");
    }

    const cfg = getConfig();
    if (inputDuracao) {
      inputDuracao.value = cfg.duracaoPadraoMinutos;
    }

    atualizarPainelControle();
    atualizarTabelaPrevisaoControle();

    // Atualiza contador a cada segundo
    setInterval(() => {
      atualizarPainelControle();
    }, 1000);

    if (btnSalvarLista && textareaLista && inputDuracao) {
      btnSalvarLista.addEventListener("click", () => {
        const linhas = textareaLista.value
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => l.length > 0);

        if (linhas.length === 0) {
          alert("Digite pelo menos um professor na lista ou carregue via PDF.");
          return;
        }

        let dur = parseInt(inputDuracao.value, 10);
        if (isNaN(dur) || dur <= 0) dur = 10;

        setListaProfessores(linhas);
        setConfig({
          duracaoPadraoMinutos: dur,
          horaInicioBase: "08:00"
        });

        // Ao atualizar a lista, limpamos a atribuição atual (reinicia fila)
        localStorage.removeItem(STORAGE_ATRIB);

        atualizarPainelControle();
        atualizarTabelaPrevisaoControle();
        atualizarPainelConsulta();
        alert("Fila de professores e duração atualizadas.");
      });
    }

    if (btnProximo) {
      btnProximo.addEventListener("click", () => {
        chamarProximoDaFila();
      });
    }

    if (btnReiniciar) {
      btnReiniciar.addEventListener("click", () => {
        const confirma = confirm(
          "Isso vai reiniciar a atribuição do início da lista (zera o atendimento atual e sai do horário de almoço). Deseja continuar?"
        );
        if (!confirma) return;

        // Reinicia a fila sem alterar a lista salva
        localStorage.removeItem(STORAGE_ATRIB);
        setAlmocoAtivo(false);

        atualizarPainelControle();
        atualizarTabelaPrevisaoControle();
        atualizarPainelConsulta();
        alert("Atribuição reiniciada do início da lista.");
      });
    }

    if (btnEncerrar) {
      btnEncerrar.addEventListener("click", () => {
        const atrib = getAtribuicaoAtual();
        if (!atrib || !atrib.ativo) {
          alert("Não há atendimento em andamento.");
          return;
        }
        if (confirm("Deseja encerrar o atendimento atual?")) {
          encerrarAtribuicao();
          atualizarPainelControle();
          atualizarTabelaPrevisaoControle();
          atualizarPainelConsulta();
        }
      });
    }

    if (btnCarregarPdf && inputPdf && textareaLista) {
      btnCarregarPdf.addEventListener("click", async () => {
        const file = inputPdf.files && inputPdf.files[0];
        if (!file) {
          alert("Selecione um arquivo PDF de pontuação primeiro.");
          return;
        }

        try {
          const linhas = await extrairTextoDoPdf(file);
          const listaExtraida = montarListaAPartirDasLinhasPdf(linhas);

          if (!listaExtraida.length) {
            alert(
              "Não foi possível extrair a lista do PDF. Verifique se o arquivo está no formato esperado."
            );
            return;
          }

          setListaProfessores(listaExtraida);
          textareaLista.value = listaExtraida.join("\n");

          // Config padrão: 10 min e início às 08h
          setConfig({
            duracaoPadraoMinutos: 10,
            horaInicioBase: "08:00"
          });
          localStorage.removeItem(STORAGE_ATRIB);

          atualizarPainelControle();
          atualizarTabelaPrevisaoControle();
          atualizarPainelConsulta();
          alert("Lista carregada do PDF com sucesso!");
        } catch (e) {
          console.error(e);
          alert(
            "Ocorreu um erro ao ler o PDF. Verifique a conexão e tente novamente."
          );
        }
      });
    }

    if (btnAlmoco) {
      btnAlmoco.addEventListener("click", () => {
        const almocoAtivo = isAlmocoAtivo();
        if (!almocoAtivo) {
          // Entrar em horário de almoço
          setAlmocoAtivo(true);
          btnAlmoco.textContent = "Retomar após almoço";
        } else {
          // Sair de horário de almoço
          setAlmocoAtivo(false);
          btnAlmoco.textContent = "Horário de almoço";
        }
        atualizarPainelControle();
        atualizarTabelaPrevisaoControle();
        atualizarPainelConsulta();
      });

      // Ajusta texto inicial do botão conforme estado salvo
      if (isAlmocoAtivo()) {
        btnAlmoco.textContent = "Retomar após almoço";
      } else {
        btnAlmoco.textContent = "Horário de almoço";
      }
    }
  }
});
