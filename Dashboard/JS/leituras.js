import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getDatabase, ref, onValue } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyCVFzdyainkVX2xDB20YNNvqNg85o9lifk",
  authDomain: "eco-monitor-bc45b.firebaseapp.com",
  databaseURL: "https://eco-monitor-bc45b-default-rtdb.firebaseio.com",
  projectId: "eco-monitor-bc45b",
  storageBucket: "eco-monitor-bc45b.firebasestorage.app",
  messagingSenderId: "748242066420",
  appId: "1:748242066420:web:e8b5f5483177642247b7a1"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const auth = getAuth(app);

const MAX_LINHAS = 10;
const LIMIAR_LIGADO_W = 1;

function formatarNumeroPtBr(valor, casas = 1) {
    const num = Number(valor);
    return (Number.isFinite(num) ? num : 0).toFixed(casas).replace('.', ',');
}

function escaparHtml(texto) {
    return String(texto ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

onAuthStateChanged(auth, (user) => {
    if (!user) {
        window.location.href = "../login.html";
        return;
    }

    const btnSair = document.getElementById("btnSair");
    if (btnSair && !btnSair.dataset.bound) {
        btnSair.dataset.bound = "true";
        btnSair.addEventListener("click", () => {
            signOut(auth)
                .then(() => {
                    window.location.href = "../login.html";
                })
                .catch((err) => {
                    alert("Erro ao sair: " + err.message);
                });
        });
    }

    const tabela = document.getElementById("tabelaLeituras");
    const filtroSelect = document.getElementById("filtroDispositivo");
    const resumoLigadoEl = document.getElementById("resumoConsumoLigado");
    const resumoAcumuladoEl = document.getElementById("resumoAcumuladoTotal");
    const dispositivosRef = ref(db, 'dispositivos');

    let ultimoSnapshotDados = null;

    function atualizarOpcoesFiltro(dados) {
        if (!filtroSelect || !dados) return;
        const valorAtual = filtroSelect.value || "TODOS";
        const idsExistentes = new Set(Array.from(filtroSelect.options).map(o => o.value));

        Object.keys(dados).forEach((id) => {
            const nome = (dados[id] && dados[id].nome) || id;
            if (!idsExistentes.has(id)) {
                const opt = document.createElement("option");
                opt.value = id;
                opt.textContent = nome;
                filtroSelect.appendChild(opt);
            } else {
                const optExistente = filtroSelect.querySelector(`option[value="${CSS.escape(id)}"]`);
                if (optExistente) optExistente.textContent = nome;
            }
        });

        filtroSelect.value = valorAtual;
    }

    function extrairListaOrdenadaPorDispositivo(historicoObj, medicaoAtual) {
        const lista = [];
        if (historicoObj && typeof historicoObj === "object") {
            Object.entries(historicoObj).forEach(([chavePush, reg]) => {
                if (!reg) return;
                const ts = Number(reg.timestamp) || 0;
                lista.push({
                    chave: `${chavePush}_${ts}`,
                    ts,
                    potenciaW: Number(reg.potencia_w) || 0,
                    consumoKwh: Number(reg.consumo_kwh),
                    incrementoKwh: Number(reg.incremento_kwh),
                    temperaturaC: Number(reg.temperatura_c) || 0
                });
            });
        } else if (medicaoAtual) {
            const ts = Number(medicaoAtual.timestamp) || Date.now();
            lista.push({
                chave: `atual_${ts}`,
                ts,
                potenciaW: Number(medicaoAtual.potencia_w) || 0,
                consumoKwh: Number(medicaoAtual.consumo_kwh),
                incrementoKwh: Number(medicaoAtual.incremento_kwh),
                temperaturaC: Number(medicaoAtual.temperatura_c) || 0
            });
        }

        return lista.sort((a, b) => a.ts - b.ts);
    }

    function renderizarTabela(dados) {
        if (!tabela) return;

        atualizarOpcoesFiltro(dados);

        if (!dados) {
            tabela.innerHTML = `<tr><td colspan="5" class="text-center text-muted">Nenhuma leitura registrada.</td></tr>`;
            if (resumoLigadoEl) resumoLigadoEl.textContent = "0,0000 kWh";
            if (resumoAcumuladoEl) resumoAcumuladoEl.textContent = "0,0000 kWh";
            return;
        }

        const dispositivoSelecionado = filtroSelect ? filtroSelect.value : "TODOS";
        const linhasTabela = [];
        let totalConsumoLigadoKwh = 0;
        let totalAcumuladoKwh = 0;

        Object.keys(dados).forEach((id) => {
            const item = dados[id] || {};
            const nomeDispositivo = item.nome || id;
            const incluiNoFiltro = (dispositivoSelecionado === "TODOS" || dispositivoSelecionado === id);

            const cronologico = extrairListaOrdenadaPorDispositivo(item.historico, item.medicao_atual);
            if (cronologico.length === 0) return;

            let acumuladoLocal = 0;
            let ligadoLocalKwh = 0;

            for (let i = 0; i < cronologico.length; i++) {
                const atual = cronologico[i];
                const anterior = i > 0 ? cronologico[i - 1] : null;

                let inc = Number.isFinite(atual.incrementoKwh) ? atual.incrementoKwh : null;
                if (inc === null) {
                    if (anterior && atual.ts > anterior.ts) {
                        const deltaHoras = Math.min((atual.ts - anterior.ts) / 1000, 60) / 3600;
                        const potMediaKw = (((anterior.potenciaW || 0) + atual.potenciaW) / 2) / 1000;
                        inc = potMediaKw * deltaHoras;
                    } else {
                        inc = 0;
                    }
                }

                if (Number.isFinite(atual.consumoKwh) && atual.consumoKwh > 0) {
                    acumuladoLocal = atual.consumoKwh;
                } else {
                    acumuladoLocal += inc;
                }

                if (atual.potenciaW > LIMIAR_LIGADO_W) {
                    ligadoLocalKwh += inc;
                }

                if (incluiNoFiltro) {
                    linhasTabela.push({
                        id,
                        nome: nomeDispositivo,
                        ts: atual.ts || Date.now(),
                        potenciaW: atual.potenciaW,
                        consumoKwh: acumuladoLocal,
                        temperaturaC: atual.temperaturaC
                    });
                }
            }

            if (incluiNoFiltro) {
                totalConsumoLigadoKwh += ligadoLocalKwh;
                totalAcumuladoKwh += acumuladoLocal;
            }
        });

        if (resumoLigadoEl) {
            resumoLigadoEl.textContent = `${formatarNumeroPtBr(totalConsumoLigadoKwh, 4)} kWh`;
        }
        if (resumoAcumuladoEl) {
            resumoAcumuladoEl.textContent = `${formatarNumeroPtBr(totalAcumuladoKwh, 4)} kWh`;
        }

        const ordenadasParaExibir = linhasTabela
            .sort((a, b) => b.ts - a.ts)
            .slice(0, MAX_LINHAS);

        if (ordenadasParaExibir.length === 0) {
            tabela.innerHTML = `<tr><td colspan="5" class="text-center text-muted">Nenhuma leitura para o filtro selecionado.</td></tr>`;
            return;
        }

        tabela.innerHTML = ordenadasParaExibir.map((reg) => {
            const hora = new Date(reg.ts).toLocaleTimeString('pt-BR');
            return `
                <tr>
                    <td>${escaparHtml(hora)}</td>
                    <td>${escaparHtml(reg.nome)}</td>
                    <td>${formatarNumeroPtBr(reg.potenciaW, 1)} W</td>
                    <td>${formatarNumeroPtBr(reg.consumoKwh, 4)} kWh</td>
                    <td>${formatarNumeroPtBr(reg.temperaturaC, 1)} °C</td>
                </tr>
            `;
        }).join('');
    }

    if (filtroSelect && !filtroSelect.dataset.bound) {
        filtroSelect.dataset.bound = "true";
        filtroSelect.addEventListener("change", () => {
            if (ultimoSnapshotDados) renderizarTabela(ultimoSnapshotDados);
        });
    }

    onValue(dispositivosRef, (snapshot) => {
        ultimoSnapshotDados = snapshot.val();
        renderizarTabela(ultimoSnapshotDados);
    });
});
