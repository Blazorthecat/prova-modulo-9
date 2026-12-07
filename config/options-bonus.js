import { PICO } from './env.js';

export const ENDPOINTS = [
  'GET /products',
  'GET /search/products',
  'GET /products/:id',
  'POST /cart/items',
  'POST /orders',
  'GET /orders',
];

const thresholds = {};
for (const endpoint of ENDPOINTS) {
  thresholds[`http_req_duration{name:${endpoint}}`] = ['avg<400'];
  thresholds[`http_req_failed{name:${endpoint}}`] = ['rate<0.01'];
}

export const options = {
  scenarios: {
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
  },
  thresholds,
};
