import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getDatabase, ref, onValue, set, update } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";

// Credenciais do Firebase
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

// 1. Controle de Autenticação em Tempo Real
onAuthStateChanged(auth, (user) => {
    if (user) {
        // Usuário autenticado -> Inicia o carregamento dos dados do Firebase
        iniciarApp();
    } else {
        // Usuário não autenticado -> Redireciona para a página de login
        window.location.href = "login.html";
    }
});

// Configurar o botão de Sair/Logout na Navbar
const btnSair = document.getElementById('btnSair');
if (btnSair) {
    btnSair.addEventListener('click', () => {
        signOut(auth).then(() => {
            window.location.href = "login.html";
        });
    });
}

function iniciarApp() {
    let tarifaKwh = 0.85;

    const dispositivosRef = ref(db, 'dispositivos');
    const tarifaRef = ref(db, 'configuracoes/tarifa_kwh');

    // Escutar alterações na Tarifa em Tempo Real
    onValue(tarifaRef, (snapshot) => {
        const val = snapshot.val();
        if (val !== null && val !== undefined) {
            tarifaKwh = parseFloat(val);
        }
        const exibicao = document.getElementById('exibicaoTarifa');
        if (exibicao) {
            exibicao.innerHTML = `R$ ${tarifaKwh.toFixed(2).replace('.', ',')} <small class="fs-6 text-muted">/kWh</small>`;
        }
        const inputTarifa = document.getElementById('inputTarifa');
        if (inputTarifa) {
            inputTarifa.value = tarifaKwh;
        }
    });

    // Escutar alterações nos Dispositivos em Tempo Real
    onValue(dispositivosRef, (snapshot) => {
        const dados = snapshot.val();
        const container = document.getElementById('containerDispositivos');
        container.innerHTML = '';

        if (!dados) {
            container.innerHTML = `<div class="col-12 text-center text-muted py-5">Nenhum equipamento cadastrado ainda.</div>`;
            return;
        }

        let acumuladorPotencia = 0;
        let acumuladorGastoMes = 0;
        let contadorAparelhos = 0;

        Object.keys(dados).forEach((key) => {
            const item = dados[key];
            const medicao = item.medicao_atual || {};

            const potencia = medicao.potencia_w || 0;
            const tensao = medicao.tensao_v || 0;
            const corrente = medicao.corrente_a || 0;
            const temp = medicao.temperatura_c || 0;
            const status = medicao.status || "OK";

            const custoHora = (potencia / 1000) * tarifaKwh;
            const projecaoMes = custoHora * 24 * 30;

            acumuladorPotencia += potencia;
            acumuladorGastoMes += projecaoMes;
            contadorAparelhos++;

            const statusBadge = status === 'ALERTA_TEMP' 
                ? '<span class="badge bg-danger">Alerta Temp</span>' 
                : '<span class="badge bg-success">Online</span>';

            const iconeClass = item.tipo || 'fa-plug';
            const nomeExibicao = item.nome || key;

            const cardHTML = `
                <div class="col-12 col-md-6 col-lg-4">
                    <div class="card indicador-card shadow-sm h-100">
                        <div class="card-body">
                            <div class="d-flex justify-content-between align-items-center mb-2">
                                <h5 class="card-title m-0 fw-bold">
                                    <i class="fa-solid ${iconeClass} me-2 text-primary"></i>${nomeExibicao}
                                    <button class="btn btn-sm text-secondary border-0 p-0 ms-1 btn-editar-device" 
                                            data-id="${key}" data-nome="${nomeExibicao}">
                                        <i class="fa-solid fa-pen ms-1"></i>
                                    </button>
                                </h5>
                                ${statusBadge}
                            </div>
                            <hr>
                            <div class="row text-center mb-3">
                                <div class="col-6 border-end">
                                    <span class="small text-muted">Potência</span>
                                    <h4 class="fw-bold text-dark m-0">${potencia.toFixed(1).replace('.', ',')} W</h4>
                                </div>
                                <div class="col-6">
                                    <span class="small text-muted">Custo / Hora</span>
                                    <h4 class="fw-bold text-success m-0">R$ ${custoHora.toFixed(2).replace('.', ',')}</h4>
                                </div>
                            </div>
                            <div class="d-flex justify-content-between small text-muted mb-1">
                                <span>Tensão / Corrente:</span>
                                <strong class="text-dark">${tensao.toFixed(1)} V | ${corrente.toFixed(2)} A</strong>
                            </div>
                            <div class="d-flex justify-content-between small text-muted mb-1">
                                <span>Temperatura:</span>
                                <strong class="text-dark">${temp.toFixed(1)} °C</strong>
                            </div>
                            <div class="d-flex justify-content-between small text-muted">
                                <span>Projeção Mensal:</span>
                                <strong class="text-success fw-bold">R$ ${projecaoMes.toFixed(2).replace('.', ',')}</strong>
                            </div>
                        </div>
                    </div>
                </div>
            `;
            container.innerHTML += cardHTML;
        });

        // Atualiza KPIs do topo
        document.getElementById('totalPotencia').innerText = `${acumuladorPotencia.toFixed(1).replace('.', ',')} W`;
        document.getElementById('totalGasto').innerText = `R$ ${acumuladorGastoMes.toFixed(2).replace('.', ',')}`;
        document.getElementById('totalAparelhos').innerText = contadorAparelhos;
        document.getElementById('ultimaAtualizacao').innerText = new Date().toLocaleTimeString('pt-BR');
    });

    // Salvar nova Tarifa no Firebase
    const formTarifa = document.getElementById('formTarifa');
    if (formTarifa) {
        formTarifa.addEventListener('submit', (e) => {
            e.preventDefault();
            const novaTarifa = parseFloat(document.getElementById('inputTarifa').value);

            if (isNaN(novaTarifa) || novaTarifa < 0) return;

            set(tarifaRef, novaTarifa).then(() => {
                const modalElement = document.getElementById('modalTarifa');
                const modal = bootstrap.Modal.getInstance(modalElement) || new bootstrap.Modal(modalElement);
                modal.hide();
            }).catch((err) => {
                alert("Erro ao salvar tarifa: " + err.message);
            });
        });
    }

    // Salvar Novo Dispositivo no Firebase
    const formNovo = document.getElementById('formNovoDispositivo');
    if (formNovo) {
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
                    tensao_v: 0,
                    corrente_a: 0,
                    temperatura_c: 0,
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

    // Abrir Modal de Edição de Dispositivo
    const containerDispositivos = document.getElementById('containerDispositivos');
    if (containerDispositivos) {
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

    // Salvar Alterações do Dispositivo no Firebase
    const formEditar = document.getElementById('formEditarDispositivo');
    if (formEditar) {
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