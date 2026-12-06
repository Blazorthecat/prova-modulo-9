import { SharedArray } from 'k6/data';
import exec from 'k6/execution';
import { ADMIN_EMAIL, ADMIN_PASSWORD } from '../config/env.js';
import { gerarUsuarioUnico } from '../helpers/dados.js';
import { pensar } from '../helpers/thinkTime.js';
import { login, registrar } from '../requests/auth.js';
import { buscarProdutos, criarCategoria, criarProduto, obterProduto } from '../requests/catalogo.js';
import { adicionarItem } from '../requests/carrinho.js';
import { criarPedido } from '../requests/pedidos.js';

export { options } from '../config/options.js';

const clientes = new SharedArray('clientes', () => JSON.parse(open('../data/clientes.json')));

export function setup() {
  const token = login(ADMIN_EMAIL, ADMIN_PASSWORD);
  if (!token) throw new Error('Falha no login do admin no setup');

  const id = Date.now();
  const categoryId = criarCategoria(token, `Categoria Perf ${id}`);
  const produto = criarProduto(token, {
    name: `Produto Perf ${id}`,
    description: 'Produto criado no setup do teste de performance',
    categoryId,
    price: 99.9,
    stock: 1000000,
  });
  return { produtoNome: produto.name };
}

export function fluxoCompra(dados) {
  const usuario = gerarUsuarioUnico();
  if (registrar(usuario).status !== 201) return;

  const token = login(usuario.email, usuario.password);
  if (!token) return;

  const produtos = buscarProdutos(dados.produtoNome);
  if (!produtos.length) return;
  const productId = produtos[0].id;
  pensar();

  obterProduto(productId);
  if (!adicionarItem(token, productId, 1)) return;
  pensar();

  criarPedido(token);
  pensar();
}

export function navegarCatalogo() {
  const cliente = clientes[exec.scenario.iterationInTest % clientes.length];

  const token = login(cliente.email, cliente.senha);
  if (!token) return;

  const produtos = buscarProdutos(cliente.busca);
  if (!produtos.length) return;
  obterProduto(produtos[Math.floor(Math.random() * produtos.length)].id);
}
