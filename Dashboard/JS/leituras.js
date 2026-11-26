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

const MAX_LINHAS = 20;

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
    const dispositivosRef = ref(db, 'dispositivos');
    const historicoVisto = new Map(); // chave: `${id}_${timestamp}` -> registro

    onValue(dispositivosRef, (snapshot) => {
        const dados = snapshot.val();
        if (!tabela) return;

        if (!dados) {
            tabela.innerHTML = `<tr><td colspan="5" class="text-center text-muted">Nenhuma leitura registrada.</td></tr>`;
            return;
        }

        Object.keys(dados).forEach((id) => {
            const item = dados[id] || {};
            const medicao = item.medicao_atual;
            if (!medicao) return;

            const tsNum = Number(medicao.timestamp);
            const timestampValido = Number.isFinite(tsNum) && tsNum > 0 ? tsNum : null;
            const chaveLeitura = timestampValido ? `${id}_${timestampValido}` : `${id}_sem_ts_${medicao.potencia_w}_${medicao.temperatura_c}`;

            if (!historicoVisto.has(chaveLeitura)) {
                historicoVisto.set(chaveLeitura, {
                    ts: timestampValido || Date.now(),
                    nome: item.nome || id,
                    potenciaW: Number(medicao.potencia_w) || 0,
                    temperaturaC: Number(medicao.temperatura_c) || 0
                });
            } else {
                // Atualiza nome caso o usuário tenha renomeado o dispositivo
                historicoVisto.get(chaveLeitura).nome = item.nome || id;
            }
        });

        const registrosOrdenados = Array.from(historicoVisto.values())
            .sort((a, b) => b.ts - a.ts)
            .slice(0, MAX_LINHAS);

        // Mantém o Map limitado às últimas entradas relevantes
        if (historicoVisto.size > MAX_LINHAS * 3) {
            const chavesManter = new Set(registrosOrdenados.map(r => `${r.nome}_${r.ts}`));
            for (const k of historicoVisto.keys()) {
                if (historicoVisto.size <= MAX_LINHAS) break;
                if (!chavesManter.has(k)) historicoVisto.delete(k);
            }
        }

        tabela.innerHTML = registrosOrdenados.map((reg) => {
            const hora = new Date(reg.ts).toLocaleTimeString('pt-BR');
            const potenciaKw = reg.potenciaW / 1000;

            return `
                <tr>
                    <td>${escaparHtml(hora)}</td>
                    <td>${escaparHtml(reg.nome)}</td>
                    <td>${formatarNumeroPtBr(reg.potenciaW, 1)} W</td>
                    <td>${formatarNumeroPtBr(potenciaKw, 3)} kW</td>
                    <td>${formatarNumeroPtBr(reg.temperaturaC, 1)} °C</td>
                </tr>
            `;
        }).join('');
    });
});