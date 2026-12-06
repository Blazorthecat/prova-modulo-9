import exec from 'k6/execution';

export function gerarUsuarioUnico() {
  const sufixo = `${Date.now()}-${exec.vu.idInTest}-${exec.scenario.iterationInTest}`;
  return {
    name: `Usuario Perf ${sufixo}`,
    email: `perf.${sufixo}@teste.local`,
    password: `Senha${sufixo}`,
  };
}
