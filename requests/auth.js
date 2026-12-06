import http from 'k6/http';
import { check } from 'k6';
import { BASE_URL } from '../config/env.js';
import { params } from './params.js';

export function registrar(usuario) {
  const res = http.post(`${BASE_URL}/auth/register`, JSON.stringify(usuario), params('POST /auth/register'));
  check(res, {
    'cadastro: status 201': (r) => r.status === 201,
    'cadastro: e-mail retornado': (r) => r.status === 201 && r.json('user.email') === usuario.email,
  });
  return res;
}

export function login(email, password) {
  const res = http.post(`${BASE_URL}/auth/login`, JSON.stringify({ email, password }), params('POST /auth/login'));
  const ok = check(res, {
    'login: status 200': (r) => r.status === 200,
    'login: token retornado': (r) => r.status === 200 && !!r.json('token'),
  });
  return ok ? res.json('token') : null;
}
