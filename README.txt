# Plinko VIP Online

## Rodar no computador
1. Instale Node.js.
2. Abra um terminal nesta pasta.
3. Execute `npm install`
4. Execute `npm start`
5. Abra `http://localhost:3000` para participantes e `http://localhost:3000/admin` para o painel.

## Publicar
Publique esta pasta em um serviço de hospedagem que aceite aplicações Node.js.
Configure:
- Build command: `npm install`
- Start command: `npm start`
- Environment variable `ADMIN_PASSWORD`: defina uma senha forte sua.

A tela pública é a raiz `/`; o painel de controle é `/admin`.
A senha padrão `troque-esta-senha` serve apenas para testes locais. Troque-a antes de publicar.

## Observações
Esta versão mantém a fila em memória: se o servidor reiniciar, a fila e o último resultado são apagados.
A escolha da casa vencedora é feita pelo operador no painel depois da animação, para registrar o resultado observado.
