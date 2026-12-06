import { sleep } from 'k6';

export function pensar(min = 1, max = 3) {
  sleep(min + Math.random() * (max - min));
}
