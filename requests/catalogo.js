import http from 'k6/http';
import { check } from 'k6';
import { BASE_URL } from '../config/env.js';
import { params } from './params.js';

export function criarCategoria(token, nome) {
  const res = http.post(`${BASE_URL}/categories`, JSON.stringify({ name: nome }), params('POST /categories', token));
  check(res, { 'categoria: status 201': (r) => r.status === 201 });
  return res.json('id');
}

export function criarProduto(token, produto) {
  const res = http.post(`${BASE_URL}/products`, JSON.stringify(produto), params('POST /products', token));
  check(res, { 'produto: status 201': (r) => r.status === 201 });
  return res.json();
}

export function buscarProdutos(termo) {
  const res = http.get(`${BASE_URL}/search/products?q=${encodeURIComponent(termo)}&limit=10`, params('GET /search/products'));
  const ok = check(res, {
    'busca: status 200': (r) => r.status === 200,
    'busca: encontrou produtos': (r) => r.status === 200 && r.json('items').length > 0,
  });
  return ok ? res.json('items') : [];
}

export function obterProduto(id) {
  const res = http.get(`${BASE_URL}/products/${id}`, params('GET /products/:id'));
  check(res, {
    'produto: status 200': (r) => r.status === 200,
    'produto: id confere': (r) => r.status === 200 && r.json('id') === id,
  });
  return res;
}

export function listarProdutos(pagina) {
  const res = http.get(`${BASE_URL}/products?page=${pagina}&limit=20`, params('GET /products'));
  check(res, {
    'listagem: status 200': (r) => r.status === 200,
    'listagem: possui produtos': (r) => r.status === 200 && r.json('items').length > 0,
  });
  return res;
}
