# Ônix

Controle de empréstimos: clientes, parcelas, vencimentos, pagamentos, recibos e relatórios. Funciona como site instalável e como app Android.

- **Abrir o app:** https://ryanlucas8831-design.github.io/onix/
- **Baixar o APK:** aba [Releases](https://github.com/ryanlucas8831-design/onix/releases/latest)

## Onde ficam os dados

Só no aparelho de quem usa. Nada é enviado para este repositório nem para um servidor. Trocar de aparelho é pelo backup, em Ajustes.

## Pastas

| Pasta | O que tem |
|---|---|
| `fonte/` | O app: telas (`index.html`, `app.js`), contas (`nucleo.js`) e o teste das contas |
| `www/` | O app pronto, gerado por `python3 montar.py` |
| `android/` | Projeto Android (Capacitor) |
| `.github/workflows/` | Publica o site e monta o APK a cada mudança |

## Assinatura do APK

O segredo `ONIX_CHAVE` (Settings, Secrets and variables, Actions) protege a chave que assina o app. Na primeira montagem a chave é criada e guardada aqui criptografada. Não troque nem apague o segredo: sem ele, as próximas versões não instalam por cima da atual.
