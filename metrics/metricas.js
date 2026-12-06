import { Counter, Rate, Trend } from 'k6/metrics';

export const checkoutDuracao = new Trend('checkout_duracao', true);
export const checkoutSucesso = new Rate('checkout_sucesso');
export const pedidosCriados = new Counter('pedidos_criados');
