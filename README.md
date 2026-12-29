# Cartela Bingo — meta de R$ 6.000 no ano

Cartela de bingo de 5x5 (25 valores) para marcar o que você consegue no dia.
Valores entre R$ 20 e R$ 800. Tudo salvo no próprio aparelho (nada vai para servidor).

## O que o app faz

- Gera uma cartela com 25 valores únicos entre R$ 20 e R$ 800
  (10 baixos, 10 médios, 5 altos).
- Toque em um valor marca hoje; toque de novo desmarca.
- Soma todas as marcações do ano atual e mostra o progresso
  (total, faltam para R$ 6.000, dias restantes, quanto por dia).
- Histórico agrupado por dia, com o total de cada dia e opção de remover.
- Detecta linhas completas (horizontal, vertical, diagonal) e destaca as células.
- Mostra um aviso quando a meta de R$ 6.000 é batida.
- "Apagar tudo" apaga marcações e gera uma cartela nova.
- Backup/restore em JSON (download do arquivo e restaurar por arquivo).

## Instalar no celular

O app é uma PWA: funciona no navegador e pode ser instalado.

- iPhone: abra o link no **Safari** → botão Compartilhar → "Adicionar à Tela de Início".
  (No iPhone, o Chrome não instala como app independente.)
- Android: abra o link no **Chrome** → menu ⋮ → "Instalar app" / "Adicionar à tela inicial".

Precisa de HTTPS para instalar e para funcionar offline (service worker).

## Site publicado

**https://devgui01.github.io/cartela-bingo/**

Repositório: https://github.com/devgui01/cartela-bingo

Hospedagem: GitHub Pages (HTTPS, automático). Para atualizar, faça push na branch `main`.

## Publicar em outro lugar (qualquer hospedagem estática com HTTPS)

A pasta inteira é o site. Opções gratuitas: GitHub Pages, Netlify, Cloudflare Pages.
Suba a pasta como está (sem build). Depois abra a URL no celular e instale.

Local, para testar:

    cd cartela-bingo
    python3 -m http.server 8000
    # abra http://localhost:8000

## Estrutura

    index.html          tela
    css/style.css       estilo
    js/app.js           lógica (geração de cartela, marcações, totais, backup)
    sw.js               cache offline
    manifest.json       metadados de instalação
    icons/              ícones (192, 512, maskable, apple-touch)
    make_icons.py       regenera os ícones
    test-app.js         testes automatizados (Playwright)
    package.json        dependência de dev para rodar os testes

## Testar

    npm install
    npx playwright install chromium
    python3 -m http.server 8765 &
    npm test

Testes no site já publicado (GitHub Pages):

    node test-producao.js

O teste verifica: faixa de valores, valores únicos, marcar/desmarcar,
persistência, soma de dias passados, histórico por dia, remoção por ✕,
backup/restore, validação de dados inválidos, meta batida e overlay.

## Backup

O botão "Baixar backup (JSON)" salva um arquivo com a cartela e todas as
marcações. Para restaurar: abra o app → "Backup, instalação e ajuda" →
"Restaurar backup" e escolha o arquivo. O formato aceita também o backup
antigo (estado direto, sem o bloco `estado`).

## Observações

- Os dados ficam no navegador/aparelho (localStorage). Trocar de celular
  ou limpar dados do site apaga tudo: use o backup com frequência.
- "Ano novo" não apaga sozinho: o aviso aparece quando o ano do saldo
  é diferente do ano atual.
- Este app é uma ferramenta pessoal de controle/meta, não é um sorteio
  regulamentado.
