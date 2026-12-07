# Bônus: endpoints fora do SLO

## Resumo

Encontrei **4 endpoints** da API de eCommerce que violam o SLO quando recebem carga:

| Endpoint | Violação | Valor medido | SLO |
|---|---|---|---|
| `GET /products` | Latência média | **1.482,65 ms** | ≤ 400 ms |
| `GET /search/products` | Latência média | **1.736,61 ms** | ≤ 400 ms |
| `POST /orders` | Taxa de erros | **90,32%** (1484 de 1643) | ≤ 1% |
| `GET /orders` | Taxa de erros | **53,20%** (874 de 1643) | ≤ 1% |

Os outros endpoints exercitados no mesmo teste (`GET /products/:id` e `POST /cart/items`) ficaram dentro do SLO: média abaixo de 1 ms e 0% de erros.

Execução: 06/12/2026, Windows, API e k6 na mesma máquina. Dashboard da execução: [`dashboard-bonus.html`](dashboard-bonus.html).

## SLO avaliado

Para todos os endpoints:
- latência (duração) **média** de até **400 ms**;
- até **1% de erros da aplicação**.

## Como o problema foi encontrado

### O teste

Arquivo: `tests/bonus-slo.test.js`. Configuração: `config/options-bonus.js`.

Cada SLO virou um **threshold por endpoint**. Todas as requests têm a tag `name` (definida em `requests/params.js`), então o k6 calcula as métricas separadas por endpoint:

```js
const thresholds = {};
for (const endpoint of ENDPOINTS) {
  thresholds[`http_req_duration{name:${endpoint}}`] = ['avg<400'];
  thresholds[`http_req_failed{name:${endpoint}}`] = ['rate<0.01'];
}
```

A carga segue o **modelo aberto com taxa crescente** (`ramping-arrival-rate`): sobe de 1 até `PICO` iterações por segundo em 30 s (padrão: 20), mantém por 1 min e desce em 20 s.

```js
slo_carga_crescente: {
  executor: 'ramping-arrival-rate',
  startRate: 1,
  timeUnit: '1s',
  preAllocatedVUs: 20,
  maxVUs: 99,
  stages: [
    { duration: '30s', target: PICO },
    { duration: '1m', target: PICO },
    { duration: '20s', target: 0 },
  ],
},
```

### As requests realizadas

Cada iteração faz este fluxo, com um token de cliente obtido no `setup()`:

```js
export default function (dados) {
  const token = dados.tokens[(exec.vu.idInTest - 1) % dados.tokens.length];

  listarProdutos(1 + Math.floor(Math.random() * 50));

  const produtos = buscarProdutos(dados.produtoNome);
  if (!produtos.length) return;
  const productId = produtos[0].id;

  obterProduto(productId);
  if (adicionarItem(token, productId, 1)) criarPedido(token);

  listarPedidos(token);
}
```

| Endpoint | Request enviada |
|---|---|
| `GET /products` | `GET /products?page=<1..50>&limit=20` |
| `GET /search/products` | `GET /search/products?q=Produto%20SLO%20<timestamp>&limit=10` |
| `GET /products/:id` | `GET /products/<id retornado pela busca>` |
| `POST /cart/items` | `POST /cart/items` com `{"productId": <id>, "quantity": 1}` e `Authorization: Bearer <token>` |
| `POST /orders` | `POST /orders` (sem corpo; o pedido é criado a partir do carrinho) e `Authorization: Bearer <token>` |
| `GET /orders` | `GET /orders` e `Authorization: Bearer <token>` |

### Por que os erros são da aplicação, e não do teste

1. **Todas as requests são válidas.** Cada VU usa sempre o mesmo cliente (`exec.vu.idInTest`), então nenhum carrinho é compartilhado entre VUs. O produto é criado no `setup()` com estoque de 1.000.000, então nunca falta estoque. E o `POST /orders` só é chamado se o item entrou no carrinho (`if (adicionarItem(...))`). Na execução, **100%** dos `POST /cart/items` passaram nos checks, então todo pedido foi feito com o carrinho preenchido.
2. **As falhas são HTTP 503** com o corpo `{"error":"Falha temporária ao processar a solicitação"}`. É uma falha do servidor, não uma validação de entrada (que seria 400, 401, 404 ou 409).
3. **As mesmas requests passam com carga baixa.** Veja a comparação abaixo: com `PICO=1`, todos os endpoints ficam com 0% de erro e média em torno de 60 ms.

## Resultados

### Comparação: carga baixa × carga alta

Mesmo script, mesmas requests, mudando só a carga:

| Endpoint | Carga baixa (`PICO=1`, ~6 req/s): média | Erros | Carga alta (`PICO=20`, ~90 req/s): média | Erros |
|---|---|---|---|---|
| `GET /products` | 58,42 ms | 0,00% | **1.482,65 ms** ✗ | 0,00% |
| `GET /search/products` | 63,73 ms | 0,00% | **1.736,61 ms** ✗ | 0,00% |
| `GET /products/:id` | 0,61 ms | 0,00% | 0,92 ms | 0,00% |
| `POST /cart/items` | 0,60 ms | 0,00% | 0,59 ms | 0,00% |
| `POST /orders` | 59,38 ms | 0,00% | 57,74 ms | **90,32%** ✗ |
| `GET /orders` | 62,21 ms | 0,00% | 59,63 ms | **53,20%** ✗ |

Com carga alta, o p95 chegou a **2.510 ms** em `GET /products` e a **2.017 ms** em `GET /search/products`.

### Prints: terminal do k6 (carga alta)

Thresholds de SLO por endpoint. Os 4 cruzados aparecem com ✗ e na mensagem de erro do final:

![Thresholds com carga alta](prints/04-terminal-thresholds-carga-alta.png)

Duração e taxa de erro de cada endpoint:

![Métricas por endpoint](prints/05-terminal-metricas-por-endpoint.png)

Checks: só os de `POST /orders` e `GET /orders` falharam. Cadastro de carrinho, busca e detalhe passaram 100%:

![Checks](prints/06-terminal-checks.png)

### Prints: web dashboard (carga alta)

Visão geral: a taxa de requisições sobe e o p95 da duração sobe junto, chegando a ~2,5 s:

![Visão geral](prints/01-dashboard-visao-geral.png)

Duração das requests e taxa de falhas ao longo do tempo. A taxa de falhas passa de 20% quando a carga chega ao pico:

![Duração e falhas](prints/02-dashboard-duracao-e-falhas.png)

Resumo da execução:

![Resumo](prints/03-dashboard-resumo.png)

### Print: terminal do k6 (carga baixa, comparação)

Com `PICO=1`, as mesmas requests passam em todos os thresholds:

![Thresholds com carga baixa](prints/07-terminal-thresholds-carga-baixa.png)

## Comportamento observado em cada endpoint

- **`GET /products`:** a latência **cresce aos poucos** conforme a carga aumenta. A mediana ficou em ~811 ms e o p95 em ~2,5 s. Com carga baixa, fica em ~58 ms.
- **`GET /search/products`:** a latência **salta de uma vez**: fica em ~64 ms com carga baixa e passa direto para ~2 s acima de certo volume (mediana de 2.005 ms).
- **`POST /orders`:** a latência continua normal (~58 ms), mas cerca de **9 em cada 10 checkouts falham com 503** quando a carga passa de um limite baixo. É o endpoint mais crítico: é o que fecha a venda.
- **`GET /orders`:** também com latência normal, mas **mais da metade das consultas falha com 503**, e a taxa de erro cresce junto com a carga.

## Causa raiz (no código da API)

O código da API confirma o que o teste mediu. Os quatro endpoints chamam `applyProfile()` (`src/utils/performance.js`), que injeta atraso ou erro conforme as requisições por segundo recebidas pelo servidor:

| Endpoint | Perfil | Comportamento |
|---|---|---|
| `GET /products` | `gradual-latency` | 50 ms até 30 req/s; 200 ms até 60; 800 ms até 100; **2.500 ms** acima disso |
| `GET /search/products` | `abrupt-latency` | 50 ms até 60 req/s; **2.000 ms** acima disso |
| `POST /orders` | `abrupt-errors` | 0% de erro até 10 req/s; **90% de erros 503** acima disso |
| `GET /orders` | `gradual-errors` | 0% até 30 req/s; 15% até 60; 30% até 100; **80%** acima disso |

Os valores medidos batem com isso: mediana de ~800 ms e p95 de 2,5 s em `GET /products`, mediana de 2 s em `GET /search/products` e 90,32% de erro em `POST /orders`.

## Como reproduzir

1. Suba a API (`npm start` na pasta da API).
2. Na raiz deste projeto, rode:
   ```powershell
   $env:K6_WEB_DASHBOARD="true"; $env:K6_WEB_DASHBOARD_EXPORT="docs/bonus/dashboard-bonus.html"; k6 run tests/bonus-slo.test.js
   ```
3. Para a comparação com carga baixa:
   ```powershell
   k6 run -e PICO=1 tests/bonus-slo.test.js
   ```

O teste **termina reprovado de propósito**: os thresholds cruzados são a evidência do problema.
