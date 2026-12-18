// dependencias
const path = require('path');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors'); // permissão de acesso
const db = require('./firebaseConfig'); // conexão com o Firestore

// rotas
const familiasRoutes = require('./routes/familias');
const participantesRoutes = require('./routes/participantes');

// configurações do servidor
const app = express(); // cria
const server = http.createServer(app);
const io = new Server(server);

app.set('io', io); // deixa o Socket.IO disponível nas rotas

app.use(express.json()); // prepara p recepção de dados JSON
app.use(cors()); // habilita permisoes de acessos externos

// rota limpa para a tela de criar família
app.get('/criar-jogo', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'criar-jogo.html'));
});

app.use(express.static('public')); // os arquivos na pasta public são visiveis ao navegador

// ativa rotas
app.use('/api/familias', familiasRoutes);
app.use('/api/participantes', participantesRoutes);

// conexão em tempo real por sala de participante
io.on('connection', (socket) => {
  socket.on('entrar_sala', (participanteId) => {
    if (participanteId) {
      socket.join('participante_' + participanteId);
    }
  });
});

// limpeza automática de grupos expirados (novos com expiraEm e antigos com criadoEm + 60 dias)
async function limparGruposExpirados() {
  try {
    const agora = new Date();
    const sessentaDiasMs = 60 * 24 * 60 * 60 * 1000;
    const todasFamilias = await db.collection('familias').get();

    for (const docFamilia of todasFamilias.docs) {
      const dados = docFamilia.data();

      const dataExpiracao = dados.expiraEm
        ? dados.expiraEm.toDate()
        : dados.criadoEm
          ? new Date(dados.criadoEm.toDate().getTime() + sessentaDiasMs)
          : null;

      if (dataExpiracao && dataExpiracao <= agora) {
        const familiaId = docFamilia.id;
        const batch = db.batch();

        // Apaga participantes da família expirada
        const participantes = await db
          .collection('participantes')
          .where('familiaId', '==', familiaId)
          .get();
        participantes.forEach((doc) => batch.delete(doc.ref));

        // Apaga mensagens da família expirada
        const mensagens = await db
          .collection('mensagens')
          .where('familiaId', '==', familiaId)
          .get();
        mensagens.forEach((doc) => batch.delete(doc.ref));

        // Apaga a própria família
        batch.delete(docFamilia.ref);
        await batch.commit();
        console.log(`Família expirada removida automaticamente: ${familiaId}`);
      }
    }
  } catch (err) {
    console.error('Erro na limpeza automática de grupos expirados:', err);
  }
}

server.keepAliveTimeout = 120 * 1000;
server.headersTimeout = 120 * 1000;

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log('Servidor rodando na porta ' + PORT);
  setTimeout(() => {
    limparGruposExpirados();
  }, 5000);
  setInterval(limparGruposExpirados, 24 * 60 * 60 * 1000);
});