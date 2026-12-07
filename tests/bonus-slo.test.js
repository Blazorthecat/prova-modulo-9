import exec from 'k6/execution';
import { ADMIN_EMAIL, ADMIN_PASSWORD } from '../config/env.js';
import { login } from '../requests/auth.js';
import { buscarProdutos, criarCategoria, criarProduto, listarProdutos, obterProduto } from '../requests/catalogo.js';
import { adicionarItem } from '../requests/carrinho.js';
import { criarPedido, listarPedidos } from '../requests/pedidos.js';

export { options } from '../config/options-bonus.js';

const CLIENTES_SEED = 99;

export function setup() {
  const admin = login(ADMIN_EMAIL, ADMIN_PASSWORD);
  if (!admin) throw new Error('Falha no login do admin no setup');

  const id = Date.now();
  const categoryId = criarCategoria(admin, `Categoria SLO ${id}`);
  const produto = criarProduto(admin, {
    name: `Produto SLO ${id}`,
    description: 'Produto criado no setup do teste de SLO',
    categoryId,
    price: 49.9,
    stock: 1000000,
  });

  const tokens = [];
  for (let i = 1; i <= CLIENTES_SEED; i++) {
    const token = login(`cliente${i}@ecommerce.local`, '123456');
    if (token) tokens.push(token);
  }
  return { produtoNome: produto.name, tokens };
}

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
