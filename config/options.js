import { VUS, RATE } from './env.js';

export const options = {
  scenarios: {
    compra_modelo_fechado: {
      executor: 'ramping-vus',
      exec: 'fluxoCompra',
      startVUs: 0,
      stages: [
        { duration: '20s', target: VUS },
        { duration: '40s', target: VUS },
        { duration: '20s', target: 0 },
      ],
      gracefulRampDown: '10s',
    },

    catalogo_modelo_aberto: {
      executor: 'constant-arrival-rate',
      exec: 'navegarCatalogo',
      rate: RATE,
      timeUnit: '1s',
      duration: '40s',
      preAllocatedVUs: 5,
      maxVUs: 20,
      startTime: '1m35s',
    },
  },

  thresholds: {
    http_req_failed: ['rate<0.05'],
    http_req_duration: ['p(95)<1500'],
    'http_req_duration{scenario:compra_modelo_fechado}': ['p(95)<1000'],
    'http_req_duration{scenario:catalogo_modelo_aberto}': ['p(95)<800'],
    checks: ['rate>0.95'],
    checkout_duracao: ['p(95)<800'],
    checkout_sucesso: ['rate>0.95'],
  },
};
