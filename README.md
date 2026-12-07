# Testes de Performance com k6: API de eCommerce

Prova de conclusão da disciplina de Testes de Performance (PGATS). Os testes usam o k6 contra a
[API de eCommerce](https://github.com/tiagotaq/ecommerce_performance_lab_api).

## O que é testado

Dois cenários no mesmo script (`tests/ecommerce.test.js`):

| Cenário | Modelo de carga | Fluxo |
|---|---|---|
| `compra_modelo_fechado` | Fechado (`ramping-vus`) | Cadastro de usuário novo → login → busca do produto → detalhe do produto → adiciona ao carrinho → cria o pedido |
| `catalogo_modelo_aberto` | Aberto (`constant-arrival-rate`) | Login de um cliente da massa de dados → busca por um termo → detalhe de um produto encontrado |

O modelo aberto começa depois que o fechado termina (`startTime`). Assim os resultados de um não interferem nos do outro.

## Estrutura

| Arquivo | Para que serve |
|---|---|
| `config/env.js` | Variáveis de ambiente (com valores padrão) |
| `config/options.js` | Scenarios, stages e thresholds |
| `config/options-bonus.js` | Cenário e thresholds do SLO (bônus) |
| `data/clientes.json` | Massa de dados (Data Driven Test) |
| `helpers/dados.js` | Geração de dados únicos |
| `helpers/thinkTime.js` | Pausa aleatória (sleep) |
| `metrics/metricas.js` | Métricas customizadas |
| `requests/params.js` | Headers JSON, token Bearer e tag de nome |
| `requests/auth.js` | Cadastro e login |
| `requests/catalogo.js` | Categorias, produtos e busca |
| `requests/carrinho.js` | Carrinho |
| `requests/pedidos.js` | Pedidos (+ métricas customizadas) |
| `tests/ecommerce.test.js` | Setup, SharedArray e os fluxos dos cenários |
| `tests/bonus-slo.test.js` | Teste do bônus: endpoints fora do SLO |
| `docs/dashboard.html` | Web dashboard do teste principal |
| `docs/prints/` | Prints do teste principal |
| `docs/bonus/evidencias-bonus.md` | Documento de evidências do bônus |
| `docs/bonus/dashboard-bonus.html` | Web dashboard do teste do bônus |
| `docs/bonus/prints/` | Prints do bônus |

## Como executar

1. Suba a API:
   ```bash
   git clone https://github.com/tiagotaq/ecommerce_performance_lab_api
   cd ecommerce_performance_lab_api
   npm install
   npm start
   ```
2. Na pasta deste projeto, rode o teste:
   ```bash
   k6 run tests/ecommerce.test.js
   ```
3. Para mudar URL e carga com variáveis de ambiente:
   ```bash
   k6 run -e BASE_URL=http://localhost:3000 -e VUS=10 -e RATE=3 tests/ecommerce.test.js
   ```
4. Para gerar o relatório HTML do web dashboard (PowerShell):
   ```powershell
   $env:K6_WEB_DASHBOARD="true"; $env:K6_WEB_DASHBOARD_EXPORT="docs/dashboard.html"; k6 run tests/ecommerce.test.js
   ```
   No final da execução, o k6 grava o dashboard em `docs/dashboard.html`. Durante a execução, ele também fica disponível ao vivo em http://localhost:5665.

| Variável | Padrão | Uso |
|---|---|---|
| `BASE_URL` | `http://localhost:3000` | Endereço da API |
| `ADMIN_EMAIL` | `admin@ecommerce.local` | Usuário admin usado no `setup()` |
| `ADMIN_PASSWORD` | `123456` | Senha do admin |
| `VUS` | `5` | Pico de usuários virtuais do modelo fechado |
| `RATE` | `2` | Iterações por segundo do modelo aberto |
| `PICO` | `20` | Pico de iterações por segundo do teste do bônus |

> A API foi feita para degradar com carga. Acima de ~10 req/s, o `POST /orders` passa a retornar 503 em 90% das vezes, e as buscas ficam lentas acima de 60 req/s. Com `VUS` ou `RATE` altos, os thresholds devem falhar: é o comportamento esperado da API, não um defeito do teste.

---

## Onde cada conceito foi aplicado

### 1. Ramp-up e ramp-down (stages)
**Arquivo:** `config/options.js`, cenário `compra_modelo_fechado`.

O executor `ramping-vus` recebe a lista `stages`:
- `{ duration: '20s', target: VUS }`: **ramp-up**, sobe de 0 até `VUS` usuários em 20 s;
- `{ duration: '40s', target: VUS }`: mantém a carga por 40 s;
- `{ duration: '20s', target: 0 }`: **ramp-down**, desce até 0 em 20 s.

`gracefulRampDown: '10s'` dá tempo para as iterações em andamento terminarem durante a descida.

### 2. Think time (sleep)
**Arquivo:** `helpers/thinkTime.js`, função `pensar(min, max)`.

Chama `sleep()` com um tempo aleatório entre 1 e 3 segundos (`min + Math.random() * (max - min)`), para simular o usuário lendo a página ou decidindo a compra. É usada em `tests/ecommerce.test.js`, na função `fluxoCompra`, depois da busca, depois de adicionar ao carrinho e depois do pedido.

O cenário de modelo aberto não usa think time de propósito. Nele, quem define o ritmo é a taxa de chegada (`rate`), e uma pausa só prenderia o VU sem mudar o throughput.

### 3. Checks
**Arquivos:** `requests/auth.js`, `requests/catalogo.js`, `requests/carrinho.js` e `requests/pedidos.js`.

Toda requisição valida a resposta com `check()`. Exemplos:
- cadastro: `status 201` e o e-mail retornado igual ao enviado;
- login: `status 200` e `token` presente;
- busca: `status 200` e pelo menos um produto encontrado;
- produto: `status 200` e o `id` retornado igual ao pedido;
- carrinho: `status 201` e o produto presente no carrinho;
- pedido: `status 201` e status `PENDING`.

Checks não reprovam o teste sozinhos. A taxa deles é cobrada pelo threshold `checks: ['rate>0.95']` (item 4).

### 4. Thresholds
**Arquivo:** `config/options.js`, objeto `thresholds`.

São os critérios que **reprovam** o teste:
- `http_req_failed: rate<0.05`: menos de 5% de requisições com erro;
- `http_req_duration: p(95)<1500`: p95 geral abaixo de 1,5 s;
- `http_req_duration{scenario:compra_modelo_fechado}: p(95)<1000` e `{scenario:catalogo_modelo_aberto}: p(95)<800`: limites por cenário, usando a tag `scenario`;
- `checks: rate>0.95`: pelo menos 95% dos checks aprovados;
- `checkout_duracao: p(95)<800` e `checkout_sucesso: rate>0.95`: thresholds sobre as métricas customizadas (item 10).

### 5. Geração dinâmica de dados únicos
**Arquivo:** `helpers/dados.js`, função `gerarUsuarioUnico()`.

Gera `name`, `email` e `password` com um sufixo que junta:
- `Date.now()`: timestamp em ms;
- `exec.vu.idInTest`: id único do VU no teste;
- `exec.scenario.iterationInTest`: número único da iteração no cenário.

Essa combinação nunca se repete, então o `POST /auth/register` nunca recebe e-mail duplicado (a API responde 409 para e-mail repetido). É usada em `fluxoCompra`, como primeiro passo de cada iteração.

O `setup()` também cria categoria e produto com nomes únicos, usando o timestamp (`Categoria Perf <timestamp>` e `Produto Perf <timestamp>`).

### 6. Reaproveitamento de dados de outra request
**Arquivo:** `tests/ecommerce.test.js`.

- **Token:** `login()` (`requests/auth.js`) extrai o `token` da resposta, e esse token vai no header `Authorization: Bearer` do carrinho (`adicionarItem`) e do pedido (`criarPedido`). Quem monta o header é `requests/params.js`.
- **Id do produto:** em `fluxoCompra`, o `id` vem da resposta de `GET /search/products` (`produtos[0].id`) e é usado em `GET /products/:id` e em `POST /cart/items`. Em `navegarCatalogo`, um produto da busca é sorteado para o detalhe.
- **Dados do `setup()`:** o nome do produto criado no setup é usado como termo de busca em todas as iterações de `fluxoCompra` (item 9).

### 7. Variáveis de ambiente
**Arquivo:** `config/env.js`.

Cada configuração é lida de `__ENV`, com valor padrão: `__ENV.BASE_URL || 'http://localhost:3000'`. Os valores são passados na linha de comando com `-e NOME=valor` (veja "Como executar"). `BASE_URL` é usada por todos os módulos de `requests/`. `ADMIN_EMAIL` e `ADMIN_PASSWORD` são usadas no `setup()`. `VUS` e `RATE` controlam a carga em `config/options.js`.

### 8. Massa de dados externa com SharedArray (Data Driven Test)
**Arquivos:** `data/clientes.json` e `tests/ecommerce.test.js`.

```js
const clientes = new SharedArray('clientes', () => JSON.parse(open('../data/clientes.json')));
```

O JSON tem 10 clientes que já existem na API (e-mail e senha), cada um com um termo de busca. O `SharedArray` lê o arquivo uma única vez, no contexto de inicialização, e compartilha os dados entre todos os VUs em modo somente leitura, sem uma cópia por VU.

Em `navegarCatalogo`, cada iteração pega um cliente com `clientes[exec.scenario.iterationInTest % clientes.length]` (rodízio), faz login com ele e busca pelo termo dele.

### 9. Função setup
**Arquivo:** `tests/ecommerce.test.js`, função `setup()`.

Roda uma única vez, antes da carga:
1. faz login com o admin (falha o teste com `throw` se não conseguir);
2. cria uma categoria nova (`POST /categories`);
3. cria um produto exclusivo do teste nessa categoria, com estoque de 1.000.000, para que os pedidos nunca esbarrem em "Estoque insuficiente" (`POST /products`);
4. retorna `{ produtoNome }`.

O k6 entrega esse retorno como parâmetro (`dados`) para `fluxoCompra(dados)`, que busca o produto por esse nome.

### 10. Métricas customizadas
**Arquivos:** `metrics/metricas.js` (definição) e `requests/pedidos.js` (registro).

- `checkout_duracao` (**Trend**, em ms): tempo de cada `POST /orders` (`res.timings.duration`);
- `checkout_sucesso` (**Rate**): proporção de checkouts que passaram nos checks;
- `pedidos_criados` (**Counter**): total de pedidos criados com sucesso.

As três aparecem no resumo do k6. As duas primeiras também têm thresholds (item 4).

### 11. Carga com modelo fechado (quantidade de VUs)
**Arquivo:** `config/options.js`, cenário `compra_modelo_fechado`.

O executor `ramping-vus` define a carga pela **quantidade de usuários virtuais** (até `VUS`). Cada VU só começa uma nova iteração quando termina a anterior. Se a API ficar lenta, chegam menos requisições: o sistema "fecha o ciclo" com o usuário. Executa a função `fluxoCompra`.

### 12. Carga com modelo aberto (throughput)
**Arquivo:** `config/options.js`, cenário `catalogo_modelo_aberto`.

O executor `constant-arrival-rate` define a carga pelo **throughput**: `rate: RATE` iterações a cada `timeUnit: '1s'`, durante 40 s. As iterações começam no ritmo definido mesmo que a API esteja lenta. O k6 aloca VUs conforme precisa, entre `preAllocatedVUs: 5` e `maxVUs: 20`. Executa a função `navegarCatalogo`.

### 13. Modularização
O teste foi dividido por responsabilidade (veja "Estrutura"):
- `config/`: configuração (ambiente, cenários e thresholds), separada da lógica;
- `requests/`: uma função por endpoint, cada uma com seus checks. Os fluxos só combinam essas funções;
- `helpers/`: utilitários reaproveitáveis (dados únicos, think time);
- `metrics/`: métricas customizadas em um só lugar;
- `data/`: massa de dados fora do código;
- `tests/ecommerce.test.js`: só orquestra os fluxos. `options` é importado e reexportado de `config/options.js` (`export { options } from '../config/options.js'`).

Todos os módulos usam ES Modules (`import`/`export`).

## Resultado de referência

Execução local no Windows, com os valores padrão (`VUS=5`, `RATE=2`). Dashboard da execução: [`docs/dashboard.html`](docs/dashboard.html).

| Métrica | Resultado | Threshold |
|---|---|---|
| `checks` | 100% (1108/1108) | `rate>0.95` ✓ |
| `http_req_failed` | 0,00% (0/555) | `rate<0.05` ✓ |
| `http_req_duration` p(95) | 64,57 ms | `p(95)<1500` ✓ |
| `http_req_duration{scenario:compra_modelo_fechado}` p(95) | 63,87 ms | `p(95)<1000` ✓ |
| `http_req_duration{scenario:catalogo_modelo_aberto}` p(95) | 65,19 ms | `p(95)<800` ✓ |
| `checkout_duracao` p(95) | 65,15 ms | `p(95)<800` ✓ |
| `checkout_sucesso` | 100% (52/52) | `rate>0.95` ✓ |
| `pedidos_criados` | 52 | n/a |

![Thresholds do teste principal](docs/prints/04-terminal-thresholds.png)

![Dashboard do teste principal](docs/prints/01-dashboard-visao-geral.png)

## Bônus: endpoints fora do SLO

SLO: latência média de até 400 ms e até 1% de erros da aplicação, para todos os endpoints.

O teste `tests/bonus-slo.test.js` aplica uma carga aberta crescente (`ramping-arrival-rate`, de 1 até `PICO` iterações/s). Ele tem **um threshold de SLO por endpoint**, montado em `config/options-bonus.js` com a tag `name` das requests. Reaproveita os mesmos módulos de `requests/` do teste principal.

```powershell
k6 run tests/bonus-slo.test.js
```

O teste **termina reprovado de propósito**: os thresholds cruzados apontam os endpoints com problema. Na execução de referência:

| Endpoint | Violação | Medido | SLO |
|---|---|---|---|
| `GET /products` | Latência média | 1.482,65 ms | ≤ 400 ms |
| `GET /search/products` | Latência média | 1.736,61 ms | ≤ 400 ms |
| `POST /orders` | Erros (HTTP 503) | 90,32% | ≤ 1% |
| `GET /orders` | Erros (HTTP 503) | 53,20% | ≤ 1% |

As evidências completas (requests, comparação entre carga baixa e alta, saída do k6 e causa raiz) estão em [`docs/bonus/evidencias-bonus.md`](docs/bonus/evidencias-bonus.md). Dashboard da execução: [`docs/bonus/dashboard-bonus.html`](docs/bonus/dashboard-bonus.html).

![Thresholds do bônus](docs/bonus/prints/04-terminal-thresholds-carga-alta.png)
