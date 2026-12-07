import http from 'k6/http';
import { check } from 'k6';
import { BASE_URL } from '../config/env.js';
import { params } from './params.js';
import { checkoutDuracao, checkoutSucesso, pedidosCriados } from '../metrics/metricas.js';

export function criarPedido(token) {
  const res = http.post(`${BASE_URL}/orders`, null, params('POST /orders', token));
  const ok = check(res, {
    'pedido: status 201': (r) => r.status === 201,
    'pedido: status PENDING': (r) => r.status === 201 && r.json('status') === 'PENDING',
  });
  checkoutDuracao.add(res.timings.duration);
  checkoutSucesso.add(ok);
  if (ok) pedidosCriados.add(1);
  return res;
}

export function listarPedidos(token) {
  const res = http.get(`${BASE_URL}/orders`, params('GET /orders', token));
  check(res, { 'pedidos: status 200': (r) => r.status === 200 });
  return res;
}
