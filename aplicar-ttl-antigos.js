const db = require('./firebaseConfig');

const COLECOES = ['familias', 'participantes', 'mensagens'];
const DIAS_PADRAO = 60;

async function atualizarDadosAntigos() {
  const dataExpiracao = new Date(Date.now() + DIAS_PADRAO * 24 * 60 * 60 * 1000);
  console.log('Marcando expiraEm para:', dataExpiracao.toLocaleString('pt-BR'));

  for (const nomeColecao of COLECOES) {
    const snapshot = await db.collection(nomeColecao).get();
    let atualizados = 0;
    let batch = db.batch();
    let operacoes = 0;

    for (const doc of snapshot.docs) {
      if (!doc.data().expiraEm) {
        batch.update(doc.ref, { expiraEm: dataExpiracao });
        atualizados++;
        operacoes++;

        if (operacoes === 450) {
          await batch.commit();
          batch = db.batch();
          operacoes = 0;
        }
      }
    }

    if (operacoes > 0) {
      await batch.commit();
    }

    console.log(`Coleção "${nomeColecao}": ${atualizados} documento(s) atualizado(s).`);
  }

  console.log('Concluído! Pode apagar este arquivo.');
  process.exit(0);
}

atualizarDadosAntigos().catch((err) => {
  console.error('Erro:', err);
  process.exit(1);
});