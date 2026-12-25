// Dados do projeto no Firebase. Não são senha: quem protege os dados são o login e o firestore.rules.
// Com null no lugar deles, o app funciona só no aparelho, sem mostrar o login.
window.ONIX_FIREBASE = { apiKey: 'AIzaSyDRLRzKKdE0pUcrmUdrpS0XgDUwfE0CleA', authDomain: 'onix-81b7b.firebaseapp.com', projectId: 'onix-81b7b', storageBucket: 'onix-81b7b.firebasestorage.app', messagingSenderId: '327018708242', appId: '1:327018708242:web:781ab7026e617aefb647cb' };
// true mostra "Continuar com o Google" no site.
window.ONIX_GOOGLE = false;
// IA do relatório. null deixa desligada. Para ligar: { modelo: 'nome-do-modelo', recaptcha: 'chave-de-site-do-reCAPTCHA' } e rode montar.py.
window.ONIX_IA = null;
