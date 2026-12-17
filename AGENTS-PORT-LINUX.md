# Instruções para agentes — port do VolktraEditor para Linux

> **Escopo:** este documento orienta agentes de IA que trabalham na adaptação Linux deste fork. Ele complementa o `CLAUDE.md` existente; não substitui as regras funcionais e editoriais do projeto.

## 1. Objetivo

Portar o VolktraEditor para Linux, preservando o máximo possível da arquitetura e das funcionalidades originais e mantendo a versão Windows funcional.

O alvo inicial de validação é **CachyOS (base Arch Linux) com KDE Plasma e Wayland**, mas as soluções devem evitar dependência desnecessária de uma única distribuição ou ambiente gráfico.

## 2. Regra de precedência e preservação

1. Leia este arquivo, o `CLAUDE.md`, o `README.md` e `AUDITORIA-PORT-LINUX.md` antes de alterar o projeto.
2. Respeite as regras originais do `CLAUDE.md`, exceto quando houver conflito explícito com uma adaptação de plataforma documentada neste arquivo.
3. Não remova, enfraqueça nem substitua o comportamento Windows para fazer Linux funcionar.
4. Não reescreva a interface, o motor de edição ou a arquitetura em Node.js sem evidência de que a mudança é indispensável.
5. Não migre para Electron, Tauri, Python ou outro stack sem aprovação explícita do responsável pelo projeto.
6. Prefira módulos ou funções específicos por plataforma e mantenha interfaces compartilhadas pequenas.
7. Não altere funcionalidades não relacionadas ao port.

## 3. Estado real do projeto

- O branch de desenvolvimento do port é `linux-port`.
- O branch `main` deve permanecer como referência estável do fork.
- O port está em fase inicial; não existe ainda uma versão Linux validada.
- A auditoria inicial é estática. Não trate compatibilidade de Playwright, Chromium, FFmpeg, NVENC, Whisper, SQLite, KWallet ou qualquer outra dependência como comprovada sem executar testes.
- Consulte o relatório `AUDITORIA-PORT-LINUX.md` e atualize-o quando descobertas importantes invalidarem ou complementarem suas conclusões.

## 4. Bloqueio de licença — não ignorar

**Não adicione uma licença GPL, MIT, Apache ou qualquer outra ao projeto inteiro sem confirmação documentada de que o titular dos direitos autorais do código original autorizou essa licença ou concedeu direitos compatíveis.**

A ausência de um arquivo de licença no repositório original não significa que o código esteja em domínio público ou liberado para relicenciamento. O fato de o GitHub permitir criar um fork também não concede automaticamente direitos gerais de modificar, redistribuir ou sublicenciar o conteúdo.

Até que a situação seja esclarecida:

- Preserve os avisos de autoria e copyright existentes.
- Não remova nem altere avisos de terceiros.
- Não afirme no README que o projeto inteiro é GPL ou open source sob uma licença específica.
- Não distribua binários nem publique instruções que afirmem direitos de redistribuição ainda não confirmados.
- Separe claramente código original, contribuições novas e componentes de terceiros.
- Registre a autorização e seu escopo em documentação antes de adicionar uma licença ao conjunto do projeto.

Uma licença para contribuições próprias, se considerada, precisa ser redigida de forma que não dê a entender que relicencia o código upstream. Não faça isso automaticamente: solicite decisão do responsável.

## 5. Estratégia de compatibilidade

### 5.1 Detecção de plataforma

- Use `process.platform` para diferenciar `win32`, `linux` e, quando necessário, `darwin`.
- Não espalhe condicionais duplicadas por todo o projeto. Centralize operações de sistema operacional quando isso reduzir acoplamento.
- Não assuma que toda distribuição Linux usa os mesmos caminhos, gerenciadores de pacotes, serviços ou desktop.
- Para configurações e dados de usuário, respeite `XDG_CONFIG_HOME`, `XDG_DATA_HOME`, `XDG_CACHE_HOME` e seus padrões, com fallback seguro.

### 5.2 Dependências e instalação

- Preserve os instaladores Windows existentes.
- Crie scripts Linux separados, com nomes claros e permissões executáveis.
- Não use `winget`, PowerShell, `cmd.exe`, `npm.cmd` ou caminhos Windows no fluxo Linux.
- Não instale pacotes automaticamente com privilégios de root sem informar e obter consentimento.
- Não assuma que o usuário usa GNOME; o ambiente-alvo inicial é KDE Plasma.
- Verifique a versão real do Node exigida por cada recurso. A área YouTube usa `node:sqlite` e o próprio código exige Node 22.13 ou superior.
- Não atualize versões fixadas no `package.json` ou lockfile como efeito colateral de uma adaptação sem necessidade demonstrada.

### 5.3 Navegador e Playwright

- Preserve a implementação Windows atual.
- No Linux, descubra navegadores por meios compatíveis com Linux e Playwright, sem presumir caminhos fixos.
- Não use argumentos Direct3D, como `--use-angle=d3d11`, no caminho Linux.
- Teste WebGL e registre o renderer efetivamente utilizado.
- Mantenha fallback de renderização por software quando aceleração gráfica não estiver disponível.
- Não declare aceleração NVIDIA funcionando apenas porque o driver está instalado.

### 5.4 FFmpeg e GPU

- Confirme qual binário FFmpeg está sendo executado e sua saída de `-version` e `-encoders`.
- Teste cada encoder por uma codificação real; não confie apenas na presença do nome na lista.
- Valide `h264_nvenc` no ambiente Linux antes de oferecê-lo como opção funcional.
- Preserve fallback x264.
- Não assuma que o pacote `ffmpeg-static` contém todos os codecs ou recursos disponíveis no FFmpeg do sistema.
- Registre logs e comandos de teste reproduzíveis.

### 5.5 Armazenamento seguro

- Nunca grave tokens, senhas ou credenciais em texto puro.
- Não substitua DPAPI por arquivo local sem criptografia.
- Investigue Secret Service e integração com KWallet no KDE, verificando o serviço disponível na sessão real.
- Se o cofre seguro não estiver disponível, informe claramente a limitação e não persista o segredo.
- Preserve o backend DPAPI no Windows.

### 5.6 Seleção de arquivos e integração desktop

- Substitua Windows Forms apenas no caminho Linux.
- Prefira integração por portal/diálogo nativo compatível com KDE, evitando dependência obrigatória de bibliotecas GNOME quando houver alternativa adequada.
- Preserve arrastar e soltar quando já suportado pela interface.
- Para abrir arquivos e pastas, use ferramentas de desktop compatíveis e valide os caminhos com espaços, acentos e caracteres Unicode.
- Crie atalhos Linux `.desktop` sem remover atalhos Windows.

### 5.7 Fontes e conteúdo de terceiros

- Não copie fontes proprietárias de `C:\Windows\Fonts` para o pacote Linux.
- Antes de escolher uma fonte substituta, verifique sua licença e se ela já está incluída legalmente no projeto.
- Não altere silenciosamente a tipografia Windows.
- Preserve avisos e licenças de bibliotecas, modelos, fontes e demais recursos de terceiros.

## 6. Processo obrigatório para cada alteração

Antes de editar:

1. Identifique o comportamento atual e os arquivos envolvidos.
2. Leia os módulos e testes relacionados; não conclua com base apenas no nome do arquivo ou em trechos isolados.
3. Defina o comportamento esperado no Windows e no Linux.
4. Verifique se existe uma forma menor de implementar a mudança.
5. Escreva ou atualize testes para o comportamento novo, quando testável.

Durante a implementação:

1. Faça a menor alteração coerente.
2. Mantenha a lógica específica de cada plataforma isolada.
3. Não introduza dependências sem justificar tamanho, licença, manutenção e necessidade.
4. Não altere arquivos gerados ou lockfiles sem necessidade.
5. Não esconda erros com fallback silencioso.

Depois de editar:

1. Execute os testes relevantes e registre o comando e o resultado.
2. Execute `npm test` quando a alteração puder afetar a suíte existente.
3. Execute `npm run verificar` quando a alteração afetar instalação ou dependências.
4. Quando não for possível testar no Linux, declare isso explicitamente e não marque a tarefa como concluída.
5. Revise `git diff` para garantir que não houve alterações acidentais.
6. Atualize README, auditoria ou changelog quando o comportamento/documentação do usuário mudar.
7. Faça commits pequenos, com mensagens que descrevam a alteração.

## 7. Critérios mínimos de qualidade

Uma tarefa só pode ser marcada como concluída quando:

- O comportamento solicitado está implementado.
- A versão Windows foi preservada ou a regressão foi testada.
- Os testes relevantes foram executados, ou a limitação de teste foi declarada.
- Não há credenciais em texto puro.
- Não há caminhos Windows no fluxo Linux alterado.
- Não há dependência de interface gráfica não declarada.
- O README e a auditoria não afirmam compatibilidade ainda não testada.
- O diff contém apenas alterações relacionadas à tarefa.

Use estados claros nos relatórios:

- **Implementado:** código alterado, ainda sem validação suficiente.
- **Testado:** teste executado e resultado registrado.
- **Validado no CachyOS:** comportamento confirmado no ambiente-alvo.
- **Pendente:** depende de teste, autorização, decisão ou recurso externo.

## 8. Ordem inicial de trabalho

Siga esta ordem, sem tentar portar todos os subsistemas de uma vez:

1. Resolver/documentar a situação de licença e autorização do código upstream.
2. Preparar o ambiente de teste Linux e registrar versões de Node, npm, navegador, FFmpeg e driver NVIDIA.
3. Fazer o servidor e a interface iniciarem no Linux.
4. Adaptar diretórios XDG, abertura de janela e atalho `.desktop`.
5. Criar instalador e inicializador Linux.
6. Adaptar Playwright e validar renderização/WebGL.
7. Validar FFmpeg, x264 e NVENC.
8. Adaptar seleção de arquivos e pastas.
9. Adaptar cofre seguro de credenciais.
10. Validar Whisper/ONNX, SQLite e área YouTube.
11. Adaptar atualização e distribuição.
12. Fazer testes de regressão Windows e Linux.

A ordem pode mudar somente quando uma dependência técnica comprovada exigir isso. Explique a razão antes de reorganizar o plano.

## 9. Formato obrigatório dos relatórios dos agentes

Ao concluir cada tarefa, informe:

- **Objetivo:** o que deveria mudar.
- **Arquivos alterados:** lista exata.
- **Implementação:** resumo do que foi feito.
- **Testes executados:** comandos e resultados reais.
- **Não testado:** tudo que ainda depende de validação.
- **Compatibilidade Windows:** como foi preservada/verificada.
- **Riscos e pendências:** decisões, licenças ou dependências ainda em aberto.
- **Commit:** hash e mensagem, se foi criado.

Nunca diga que algo funciona se apenas escreveu o código. Nunca invente saída de terminal, teste, versão instalada ou resultado de GPU.


## 10. Atualizações do projeto original — integração controlada

O fork deve continuar sendo **uma versão focada em Linux**. Não tente transformá-lo em uma distribuição multiplataforma nem remover o port para aproximá-lo do upstream Windows.

Antes de integrar qualquer atualização do projeto original, leia e siga `ESTRATEGIA-ATUALIZACOES-UPSTREAM.md`. Regras obrigatórias:

- Nunca copie o upstream por cima do fork nem faça merge automático diretamente em `linux-port`.
- Atualize o remoto upstream e compare commits/diffs antes de integrar.
- Faça cada sincronização em uma branch temporária criada a partir de `linux-port`.
- Revise mudanças e conflitos arquivo por arquivo, com atenção a instalador, paths, XDG, processos, browser/Playwright, FFmpeg/GPU, credenciais, banco, atualizador e arquivos de usuário.
- Preserve funcionalidades próprias do fork e adapte novidades upstream para Linux; não escolha automaticamente “ours” ou “theirs”.
- Prefira módulos Linux isolados e commits pequenos para reduzir conflitos futuros. Evite refatorações/renomeações em massa sem necessidade comprovada.
- Só integre e publique depois da revisão, testes aplicáveis e registro explícito do que não foi testado. Não declare validação Linux se não houve execução real.
- Nunca reescreva histórico publicado, use force-push ou descarte mudanças do usuário como parte da sincronização.
- Registre o SHA upstream incorporado, novidades recebidas, adaptações, conflitos, testes e pendências no relatório da rodada; atualize auditoria/changelog se necessário.

A prioridade é manter a versão Linux funcional e independente, recebendo seletivamente correções e melhorias úteis do original sem perder recursos próprios.
