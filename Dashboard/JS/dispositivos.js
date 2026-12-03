import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getDatabase, ref, onValue, remove } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";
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

const TEMPO_LIMITE_ONLINE_MS = 15000;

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

    const dispositivosRef = ref(db, 'dispositivos');
    const container = document.querySelector('main .row.g-4');

    if (container && !container.dataset.boundDelete) {
        container.dataset.boundDelete = "true";
        container.addEventListener('click', (e) => {
            const btn = e.target.closest('.btn-excluir');
            if (!btn) return;

            const idParaRemover = btn.getAttribute('data-id');
            if (!idParaRemover) return;

            if (confirm(`Deseja realmente remover o dispositivo "${idParaRemover}"?`)) {
                remove(ref(db, `dispositivos/${idParaRemover}`))
                    .catch((err) => {
                        alert("Erro ao remover dispositivo: " + err.message);
                    });
            }
        });
    }

    onValue(dispositivosRef, (snapshot) => {
        const dados = snapshot.val();
        if (!container) return;

        container.innerHTML = '';

        if (!dados) {
            container.innerHTML = '<div class="col-12 text-muted">Nenhum dispositivo encontrado no banco de dados.</div>';
            return;
        }

        const agora = Date.now();

        Object.keys(dados).forEach((id) => {
            const item = dados[id] || {};
            const medicao = item.medicao_atual || {};
            const ts = Number(medicao.timestamp);
            const atualizacaoRecente = Number.isFinite(ts) && ts > 0 && (agora - ts) <= TEMPO_LIMITE_ONLINE_MS;

            let statusTexto = "OFFLINE";
            let badgeClass = "bg-secondary";

            if (medicao.status === "AGUARDANDO_DADOS") {
                statusTexto = "AGUARDANDO";
                badgeClass = "bg-warning text-dark";
            } else if (atualizacaoRecente && medicao.status !== "OFFLINE") {
                statusTexto = medicao.status || "ONLINE";
                badgeClass = medicao.status === "ALERTA_TEMP" ? "bg-danger" : "bg-success";
            }

            const nomeSeguro = escaparHtml(item.nome || id);
            const idSeguro = escaparHtml(id);
            const consumoKwh = Number(medicao.consumo_kwh) || 0;

            const cardHTML = `
                <div class="col-12 col-md-6 col-lg-4">
                    <div class="card indicador-card shadow-sm h-100">
                        <div class="card-body">
                            <h4>
                                <img src="../Imagens/dispositivo.png" alt="Dispositivo" class="icone" style="width:24px; margin-right:8px;">
                                ${nomeSeguro}
                            </h4>
                            <p class="text-muted">ID: ${idSeguro}</p>
                            <hr>
                            <p><strong>Status:</strong> <span class="badge ${badgeClass}">${escaparHtml(statusTexto)}</span></p>
                            <p><strong>Potência:</strong> ${formatarNumeroPtBr(medicao.potencia_w, 1)} W</p>
                            <p><strong>Consumo acumulado:</strong> ${formatarNumeroPtBr(consumoKwh, 4)} kWh</p>
                            <p><strong>Temperatura:</strong> ${formatarNumeroPtBr(medicao.temperatura_c, 1)} °C</p>

                            <button class="btn btn-outline-danger btn-sm btn-excluir" data-id="${idSeguro}">
                                Remover Dispositivo
                            </button>
                        </div>
                    </div>
                </div>
            `;
            container.innerHTML += cardHTML;
        });
    });
});
