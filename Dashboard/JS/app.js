import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getDatabase, ref, onValue, set, update } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";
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

const LIMIAR_LIGADO_W = 1;
const MAX_INTERVALO_SEGUNDOS = 60;
const TEMPO_LIMITE_ONLINE_MS = 15000;

function escaparHtml(texto) {
    return String(texto ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function sanitizarClasseIcone(tipo) {
    const permitidos = new Set(['fa-snowflake', 'fa-refrigerator', 'fa-tv', 'fa-plug']);
    return permitidos.has(tipo) ? tipo : 'fa-plug';
}

function formatarMoedaPtBr(valor) {
    const num = Number(valor);
    return `R$ ${(Number.isFinite(num) ? num : 0).toFixed(2).replace('.', ',')}`;
}

function formatarDuracao(segundos) {
    const totalSeg = Math.max(0, Math.round(Number(segundos) || 0));
    const horas = Math.floor(totalSeg / 3600);
    const minutos = Math.floor((totalSeg % 3600) / 60);
    if (horas > 0) {
        return `${horas}h ${String(minutos).padStart(2, '0')}min`;
    }
    return `${minutos} min`;
}

function calcularMetricasMesDoDispositivo(item, agoraMs) {
    const dataAtual = new Date(agoraMs);
    const mesAtual = dataAtual.getMonth();
    const anoAtual = dataAtual.getFullYear();

    const historicoObj = item && item.historico && typeof item.historico === "object"
        ? item.historico
        : null;

    if (!historicoObj) {
        const medicao = (item && item.medicao_atual) || {};
        return {
            consumoMesKwh: Number(medicao.consumo_kwh) || 0,
            segundosLigadoMes: 0
        };
    }

    const entradas = Object.values(historicoObj)
        .filter(Boolean)
        .map((reg) => ({
            ts: Number(reg.timestamp) || 0,
            potenciaW: Number(reg.potencia_w) || 0,
            incrementoKwh: Number(reg.incremento_kwh)
        }))
        .filter((reg) => reg.ts > 0)
        .sort((a, b) => a.ts - b.ts);

    let consumoMesKwh = 0;
    let segundosLigadoMes = 0;

    for (let i = 0; i < entradas.length; i++) {
        const atual = entradas[i];
        const anterior = i > 0 ? entradas[i - 1] : null;

        let deltaSeg = 0;
        if (anterior && atual.ts > anterior.ts) {
            deltaSeg = Math.min((atual.ts - anterior.ts) / 1000, MAX_INTERVALO_SEGUNDOS);
        }

        let incKwh = Number.isFinite(atual.incrementoKwh) ? atual.incrementoKwh : null;
        if (incKwh === null) {
            const potMediaKw = (((anterior ? anterior.potenciaW : atual.potenciaW) + atual.potenciaW) / 2) / 1000;
            incKwh = potMediaKw * (deltaSeg / 3600);
        }

        const dt = new Date(atual.ts);
        if (dt.getMonth() === mesAtual && dt.getFullYear() === anoAtual) {
            consumoMesKwh += Math.max(0, incKwh);
            if (atual.potenciaW > LIMIAR_LIGADO_W && deltaSeg > 0) {
                segundosLigadoMes += deltaSeg;
            }
        }
    }

    return { consumoMesKwh, segundosLigadoMes };
}

onAuthStateChanged(auth, (user) => {
    if (user) {
        iniciarApp();
    } else {
        window.location.href = "login.html";
    }
});

const btnSair = document.getElementById('btnSair');
if (btnSair && !btnSair.dataset.bound) {
    btnSair.dataset.bound = "true";
    btnSair.addEventListener('click', () => {
        signOut(auth).then(() => {
            window.location.href = "login.html";
        });
    });
}

function iniciarApp() {
    let tarifaKwh = 0.85;
    let tensaoRede = 220;
    let ultimoSnapshotDispositivos = null;

    const dispositivosRef = ref(db, 'dispositivos');
    const tarifaRef = ref(db, 'configuracoes/tarifa_kwh');
    const tensaoRef = ref(db, 'configuracoes/tensao_rede');

    function renderizarDashboard(dados) {
        const container = document.getElementById('containerDispositivos');
        if (!container) return;

        container.innerHTML = '';

        if (!dados) {
            container.innerHTML = `<div class="col-12 text-center text-muted py-5">Nenhum equipamento cadastrado ainda.</div>`;
            document.getElementById('totalPotencia').innerText = "0,0 W";
            document.getElementById('totalGasto').innerText = formatarMoedaPtBr(0);
            document.getElementById('totalAparelhos').innerText = "0";
            return;
        }

        const agoraMs = Date.now();
        let acumuladorPotencia = 0;
        let acumuladorGastoMesReal = 0;
        let contadorAparelhos = 0;

        Object.keys(dados).forEach((key) => {
            const item = dados[key] || {};
            const medicao = item.medicao_atual || {};

            const tensao = Number(medicao.tensao_v) || tensaoRede;
            const temp = Number(medicao.temperatura_c) || 0;
            const status = medicao.status || "OK";

            const ts = Number(medicao.timestamp);
            const atualizacaoRecente = Number.isFinite(ts) && ts > 0 && (agoraMs - ts) <= TEMPO_LIMITE_ONLINE_MS;

            let statusBadge = '<span class="badge bg-secondary">Offline</span>';
            let estaAtivo = false;

            if (status === "AGUARDANDO_DADOS") {
                statusBadge = '<span class="badge bg-warning text-dark">Aguardando</span>';
            } else if (atualizacaoRecente && status !== "OFFLINE") {
                estaAtivo = true;
                statusBadge = status === "ALERTA_TEMP"
                    ? '<span class="badge bg-danger">Alerta Temp</span>'
                    : '<span class="badge bg-success">Online</span>';
            }

            const potenciaExibida = estaAtivo ? (Number(medicao.potencia_w) || 0) : 0;
            const correnteExibida = estaAtivo ? (Number(medicao.corrente_a) || 0) : 0;

            const custoHora = (potenciaExibida / 1000) * tarifaKwh;
            const { consumoMesKwh, segundosLigadoMes } = calcularMetricasMesDoDispositivo(item, agoraMs);
            const gastoMesReal = consumoMesKwh * tarifaKwh;
            const projecaoMes = custoHora * 24 * 30;

            acumuladorPotencia += potenciaExibida;
            acumuladorGastoMesReal += gastoMesReal;
            contadorAparelhos++;

            const iconeClass = sanitizarClasseIcone(item.tipo);
            const nomeExibicao = item.nome || key;
            const nomeSeguro = escaparHtml(nomeExibicao);
            const idSeguro = escaparHtml(key);

            const cardHTML = `
                <div class="col-12 col-md-6 col-lg-4">
                    <div class="card indicador-card shadow-sm h-100">
                        <div class="card-body">
                            <div class="d-flex justify-content-between align-items-center mb-2">
                                <h5 class="card-title m-0 fw-bold">
                                    <i class="fa-solid ${iconeClass} me-2 text-primary"></i>${nomeSeguro}
                                    <button class="btn btn-sm text-secondary border-0 p-0 ms-1 btn-editar-device" 
                                            data-id="${idSeguro}" data-nome="${nomeSeguro}">
                                        <i class="fa-solid fa-pen ms-1"></i>
                                    </button>
                                </h5>
                                ${statusBadge}
                            </div>
                            <hr>
                            <div class="row text-center mb-3">
                                <div class="col-6 border-end">
                                    <span class="small text-muted">Potência</span>
                                    <h4 class="fw-bold text-dark m-0">${potenciaExibida.toFixed(1).replace('.', ',')} W</h4>
                                </div>
                                <div class="col-6">
                                    <span class="small text-muted">Custo / Hora</span>
                                    <h4 class="fw-bold text-success m-0">${formatarMoedaPtBr(custoHora)}</h4>
                                </div>
                            </div>
                            <div class="d-flex justify-content-between small text-muted mb-1">
                                <span>Tensão / Corrente:</span>
                                <strong class="text-dark">${tensao.toFixed(1)} V | ${correnteExibida.toFixed(2)} A</strong>
                            </div>
                            <div class="d-flex justify-content-between small text-muted mb-1">
                                <span>Temperatura:</span>
                                <strong class="text-dark">${temp.toFixed(1)} °C</strong>
                            </div>
                            <div class="d-flex justify-content-between small text-muted mb-1">
                                <span>Tempo ligado no mês:</span>
                                <strong class="text-dark">${formatarDuracao(segundosLigadoMes)}</strong>
                            </div>
                            <div class="d-flex justify-content-between small text-muted mb-1">
                                <span>Gasto acumulado no mês:</span>
                                <strong class="text-primary fw-bold">${formatarMoedaPtBr(gastoMesReal)} (${consumoMesKwh.toFixed(4).replace('.', ',')} kWh)</strong>
                            </div>
                            <div class="d-flex justify-content-between small text-muted">
                                <span>Projeção Mensal:</span>
                                <strong class="text-success fw-bold">${formatarMoedaPtBr(projecaoMes)}</strong>
                            </div>
                        </div>
                    </div>
                </div>
            `;
            container.innerHTML += cardHTML;
        });

        document.getElementById('totalPotencia').innerText = `${acumuladorPotencia.toFixed(1).replace('.', ',')} W`;
        document.getElementById('totalGasto').innerText = formatarMoedaPtBr(acumuladorGastoMesReal);
        document.getElementById('totalAparelhos').innerText = contadorAparelhos;
        document.getElementById('ultimaAtualizacao').innerText = new Date().toLocaleTimeString('pt-BR');
    }

    onValue(tarifaRef, (snapshot) => {
        const val = snapshot.val();
        if (val !== null && val !== undefined) {
            const parsed = parseFloat(val);
            if (Number.isFinite(parsed) && parsed >= 0) {
                tarifaKwh = parsed;
            }
        }
        const exibicao = document.getElementById('exibicaoTarifa');
        if (exibicao) {
            exibicao.innerHTML = `R$ ${tarifaKwh.toFixed(2).replace('.', ',')} <small class="fs-6 text-muted">/kWh</small>`;
        }
        const inputTarifa = document.getElementById('inputTarifa');
        if (inputTarifa) {
            inputTarifa.value = tarifaKwh;
        }
        if (ultimoSnapshotDispositivos) {
            renderizarDashboard(ultimoSnapshotDispositivos);
        }
    });

    onValue(tensaoRef, (snapshot) => {
        const val = Number(snapshot.val());
        if (val === 127 || val === 220) {
            tensaoRede = val;
        }
        const exibicaoTensao = document.getElementById('exibicaoTensao');
        if (exibicaoTensao) {
            exibicaoTensao.textContent = `${tensaoRede} V`;
        }
        const selectTensao = document.getElementById('selectTensao');
        if (selectTensao) {
            selectTensao.value = String(tensaoRede);
        }
        if (ultimoSnapshotDispositivos) {
            renderizarDashboard(ultimoSnapshotDispositivos);
        }
    });

    onValue(dispositivosRef, (snapshot) => {
        ultimoSnapshotDispositivos = snapshot.val();
        renderizarDashboard(ultimoSnapshotDispositivos);
    });

    if (!window.__ecoMonitorTimerOffline) {
        window.__ecoMonitorTimerOffline = setInterval(() => {
            if (ultimoSnapshotDispositivos) {
                renderizarDashboard(ultimoSnapshotDispositivos);
            }
        }, 3000);
    }

    const formTarifa = document.getElementById('formTarifa');
    if (formTarifa && !formTarifa.dataset.bound) {
        formTarifa.dataset.bound = "true";
        formTarifa.addEventListener('submit', (e) => {
            e.preventDefault();
            const novaTarifa = parseFloat(document.getElementById('inputTarifa').value);
            const selectTensao = document.getElementById('selectTensao');
            const novaTensao = selectTensao && Number(selectTensao.value) === 127 ? 127 : 220;

            if (isNaN(novaTarifa) || novaTarifa < 0) return;

            Promise.all([
                set(tarifaRef, novaTarifa),
                set(tensaoRef, novaTensao)
            ]).then(() => {
                const modalElement = document.getElementById('modalTarifa');
                const modal = bootstrap.Modal.getInstance(modalElement) || new bootstrap.Modal(modalElement);
                modal.hide();
            }).catch((err) => {
                alert("Erro ao salvar configurações: " + err.message);
            });
        });
    }

    const formNovo = document.getElementById('formNovoDispositivo');
    if (formNovo && !formNovo.dataset.bound) {
        formNovo.dataset.bound = "true";
        formNovo.addEventListener('submit', (e) => {
            e.preventDefault();

            const id = document.getElementById('deviceId').value.trim();
            const nome = document.getElementById('deviceNome').value.trim();
            const tipo = document.getElementById('deviceTipo').value;

            if (!id || !nome) return;

            set(ref(db, `dispositivos/${id}`), {
                nome: nome,
                tipo: tipo,
                medicao_atual: {
                    potencia_w: 0,
                    tensao_v: tensaoRede,
                    corrente_a: 0,
                    temperatura_c: 0,
                    consumo_kwh: 0,
                    status: "AGUARDANDO_DADOS",
                    timestamp: Date.now()
                }
            }).then(() => {
                formNovo.reset();
                const modalElement = document.getElementById('modalNovoDispositivo');
                const modal = bootstrap.Modal.getInstance(modalElement) || new bootstrap.Modal(modalElement);
                modal.hide();
            }).catch((err) => {
                alert("Erro ao cadastrar dispositivo: " + err.message);
            });
        });
    }

    const containerDispositivos = document.getElementById('containerDispositivos');
    if (containerDispositivos && !containerDispositivos.dataset.boundEdit) {
        containerDispositivos.dataset.boundEdit = "true";
        containerDispositivos.addEventListener('click', (e) => {
            const btn = e.target.closest('.btn-editar-device');
            if (btn) {
                const id = btn.getAttribute('data-id');
                const nome = btn.getAttribute('data-nome');

                document.getElementById('editDeviceId').value = id;
                document.getElementById('editDeviceNome').value = nome;

                const modalElement = document.getElementById('modalEditarDispositivo');
                const modal = bootstrap.Modal.getInstance(modalElement) || new bootstrap.Modal(modalElement);
                modal.show();
            }
        });
    }

    const formEditar = document.getElementById('formEditarDispositivo');
    if (formEditar && !formEditar.dataset.bound) {
        formEditar.dataset.bound = "true";
        formEditar.addEventListener('submit', (e) => {
            e.preventDefault();

            const id = document.getElementById('editDeviceId').value;
            const novoNome = document.getElementById('editDeviceNome').value.trim();

            if (!id || !novoNome) return;

            update(ref(db, `dispositivos/${id}`), {
                nome: novoNome
            }).then(() => {
                const modalElement = document.getElementById('modalEditarDispositivo');
                const modal = bootstrap.Modal.getInstance(modalElement) || new bootstrap.Modal(modalElement);
                modal.hide();
            }).catch((err) => {
                alert("Erro ao atualizar dispositivo: " + err.message);
            });
        });
    }
}
