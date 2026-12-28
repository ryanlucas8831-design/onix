# Ônix

Controle de empréstimos: clientes, parcelas, vencimentos, pagamentos, recibos e relatórios. Funciona como site instalável e como app Android.

- **Abrir o app:** https://ryanlucas8831-design.github.io/onix/
- **Baixar o APK:** aba [Releases](https://github.com/ryanlucas8831-design/onix/releases/latest), arquivo `Onix.apk`

## Onde ficam os dados

Sem conta, só no aparelho. Com conta, no Firebase, e cada pessoa só acessa o que é seu (`firestore.rules`). Nada é enviado para este repositório.

O login só aparece depois de preencher `www/firebase-config.js`. A biblioteca `www/libs/firebase.js` é gerada a partir de `ferramentas/firebase-entrada.js` com o esbuild.

## Pastas

| Pasta | O que tem |
|---|---|
| `fonte/` | O app: telas (`index.html`, `app.js`), contas (`nucleo.js`) e o teste das contas |
| `www/` | O app pronto, gerado por `python3 montar.py` |
| `android/` | Projeto Android (Capacitor) |
| `.github/workflows/` | Publica o site e monta o APK a cada mudança |

## Assinatura do APK

O segredo `ONIX_CHAVE` (Settings, Secrets and variables, Actions) protege a chave que assina o app. Na primeira montagem a chave é criada e guardada aqui criptografada. Não troque nem apague o segredo: sem ele, as próximas versões não instalam por cima da atual.

## Falar para lançar

`fonte/voz.js` entende frases como "emprestei 500 reais para a Maria em 5 vezes", no próprio aparelho e sem IA. As frases aceitas estão em `fonte/teste-voz.js`. Nada é salvo sem a pessoa conferir.
