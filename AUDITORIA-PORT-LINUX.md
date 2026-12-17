# Auditoria técnica — port do VolktraEditor para Linux

**Data:** 17/12/2026  
**Branch de trabalho:** `linux-port`  
**Repositório:** [SM-Projetos/volktra-editor-LINUX](https://github.com/SM-Projetos/volktra-editor-LINUX)  
**Projeto de origem:** [o-dev-oculto/volktra-editor](https://github.com/o-dev-oculto/volktra-editor)

> Esta é uma auditoria estática inicial baseada nos arquivos e módulos identificados no repositório. O projeto ainda não foi instalado nem executado em Linux durante esta etapa. Portanto, compatibilidade de binários, aceleração de GPU e comportamento em runtime permanecem pendentes de teste.

## 1. Resumo executivo

O VolktraEditor **não precisa ser reescrito** para funcionar no Linux. A arquitetura principal é baseada em Node.js, módulos ES, interface web local, Playwright, FFmpeg e bibliotecas JavaScript que possuem caminhos de execução multiplataforma.

Os obstáculos mais importantes estão nas integrações com o sistema operacional:

1. Instaladores e inicializadores exclusivamente em `.bat`, PowerShell e `winget`.
2. Cofre de credenciais do YouTube implementado exclusivamente com Windows DPAPI.
3. Seleção nativa de arquivos e pastas implementada com Windows Forms via PowerShell.
4. Abertura da janela do aplicativo, descoberta do navegador e criação de atalhos com caminhos e APIs do Windows.
5. Atualizador que inicia `cmd.exe`.
6. Verificação de fontes que exige Arial Black instalada no Windows.
7. Configuração de GPU do Chromium que força argumentos específicos do Direct3D.

A recomendação é preservar o motor de edição e criar/adaptar uma camada de integração com o sistema operacional. O trabalho deve ser incremental e não deve remover funcionalidades do Windows.

## 2. Arquitetura identificada

| Camada | Implementação encontrada | Avaliação inicial |
|---|---|---|
| Aplicação | Node.js, ES modules (`.mjs`) | Multiplataforma |
| Interface | HTML/CSS/JS servidos por servidor HTTP Node local | Multiplataforma, sujeito a testes |
| Servidor | `interface/servidor.mjs`, porta padrão 4600 | Em princípio compatível |
| Renderização | Playwright 1.48.2 + Chromium/Edge/Chrome | Compatível em princípio; GPU precisa de adaptação |
| Vídeo | FFmpeg via `ffmpeg-static` 5.2.0 | Binário Linux e codecs precisam ser validados |
| Animação | Canvas, HTML e Three.js 0.170.0 | Multiplataforma; WebGL precisa de teste |
| Transcrição | Transformers.js 3.8.1 + ONNX Runtime + Whisper | Multiplataforma em princípio; binários e desempenho pendentes |
| Banco YouTube | SQLite nativo `node:sqlite` | Requer Node.js 22.13 ou superior, conforme o próprio código |
| Assistente de edição | Claude Code CLI, chamado pelo Node | CLI precisa estar instalada e acessível no PATH |
| Dados do usuário | Diretório de configuração e pastas de projetos | Caminhos devem respeitar XDG no Linux |

### Fluxo principal

1. O usuário interage com a interface web local.
2. `interface/servidor.mjs` recebe as operações e organiza os projetos.
3. Os módulos em `motor/` processam vídeo, áudio, transcrição e animações.
4. Playwright abre páginas HTML para renderizar quadros.
5. FFmpeg monta e codifica os arquivos finais.
6. Claude Code é chamado nos fluxos que precisam gerar ou ajustar a edição.

Não há evidência de que seja necessário migrar a interface para Electron ou Tauri. Isso aumentaria o escopo sem resolver os principais bloqueios atuais.

## 3. Matriz inicial de compatibilidade

### 3.1 Componentes com boa perspectiva de reaproveitamento

- Node.js e ES modules.
- Servidor HTTP local e interface web.
- Caminhos relativos construídos com `node:path` em boa parte do motor.
- Three.js e renderização baseada em HTML/Canvas.
- Transformers.js e Whisper, sujeitos à validação do ONNX Runtime no ambiente.
- SQLite nativo do Node, desde que a versão do Node seja adequada.
- Processamento de áudio e vídeo por linha de comando, desde que o FFmpeg correto esteja disponível.

Esses itens não devem ser reescritos preventivamente. Primeiro devem ser testados no Linux.

### 3.2 Componentes que exigem adaptação

| Componente/arquivo | Dependência identificada | Trabalho necessário |
|---|---|---|
| `Instalar VolktraEditor.bat` | CMD, `npm.cmd`, `winget`, PowerShell | Criar instalador Linux em shell, sem remover o instalador Windows |
| `Abrir VolktraEditor.bat` | Inicialização por CMD | Criar inicializador Linux |
| `Atualizar VolktraEditor.bat` | CMD | Criar fluxo de atualização Linux |
| `motor/instalar.mjs` | Avisos e verificações Windows, fontes do Windows e atalho Windows | Detectar Linux, validar dependências Linux e não tratar componentes Windows como obrigatórios |
| `interface/janela.mjs` | Caminhos de instalação Edge/Chrome do Windows; atalho `.lnk` via PowerShell | Descobrir Chromium/Chrome/Edge no Linux, abrir janela e criar atalho `.desktop` |
| `interface/youtube/cofre.mjs` | Windows DPAPI e `powershell.exe` | Criar backend de segredos para Linux, sem armazenar credenciais em texto puro |
| `interface/youtube/dialogos.mjs` | Windows Forms via PowerShell | Implementar seleção de arquivos/pastas compatível com Linux |
| `interface/youtube/armazem.mjs` | `APPDATA` e fallback fixo em `~/.config` | Respeitar `XDG_CONFIG_HOME` e manter opção de diretório customizado |
| `interface/atualizacoes.mjs` | Inicialização do atualizador por `cmd.exe` | Implementar processo de atualização específico para Linux |
| `motor/instalar.mjs` e `motor/fontes.mjs` | Arial Black/Impact copiados de `C:\Windows\Fonts`; padrão `ariblk.ttf` | Definir fonte padrão disponível e licenciada para Linux, preservando a escolha do usuário |
| `motor/animado.mjs` | Argumentos Chromium com `--use-angle=d3d11` | Selecionar argumentos gráficos por plataforma e testar WebGL/NVIDIA |

### 3.3 Pontos que já possuem alguma lógica multiplataforma

- `interface/janela.mjs` já usa `xdg-open` para abrir links no Linux.
- `interface/youtube/rotas.mjs` também diferencia Windows, macOS e outros sistemas para abrir o navegador.
- `interface/janela.mjs` já evita criar o atalho Windows quando `process.platform` não é `win32`.
- Vários caminhos são construídos com `path.join`, em vez de depender exclusivamente de separadores Windows.
- A opção `windowsHide` aparece em chamadas de processos; fora do Windows ela não deve ser tratada como requisito funcional, mas todas as chamadas externas ainda precisam ser verificadas.

Esses pontos reduzem o trabalho, mas não significam que o aplicativo já funcione no Linux.

## 4. Bloqueios e riscos prioritários

### P0 — Licença do código original precisa ser esclarecida

Não foi encontrado `LICENSE`, `LICENSE.md` ou `COPYING` na raiz do fork nem do repositório de origem nos caminhos verificados. O arquivo `licencas/TERCEIROS.txt` lista licenças de bibliotecas e modelos de terceiros, mas **não substitui uma licença do próprio VolktraEditor**.

Antes de publicar binários, distribuir uma versão modificada ou anunciar uma licença para o fork, é necessário obter esclarecimento/permissão do titular do código original. A existência do fork no GitHub não deve ser interpretada como concessão automática de direitos de redistribuição.

### P1 — Cofre de credenciais

O arquivo `interface/youtube/cofre.mjs` rejeita explicitamente sistemas diferentes de Windows e usa DPAPI para proteger credenciais e tokens OAuth.

No Linux, a substituição deve usar um serviço seguro de armazenamento de segredos integrado à sessão do usuário. No KDE, deve-se investigar e testar a disponibilidade do serviço Secret Service/KWallet no ambiente real. Se não houver cofre disponível, o recurso deve informar que não pode guardar credenciais com segurança; não deve recorrer silenciosamente a texto puro.

### P1 — Inicialização, instalação e atualização

Os três arquivos de entrada atuais são `.bat`. O instalador depende de `winget`, PowerShell e `npm.cmd`. O atualizador também inicia `cmd.exe`.

Será necessário criar equivalentes Linux, preferencialmente:
- `instalar-linux.sh`
- `abrir-volktraeditor.sh`
- fluxo de atualização Linux próprio

O instalador deve detectar dependências e explicar como instalá-las sem assumir uma distribuição específica. O caminho de execução principal deve funcionar no CachyOS/Arch, mas a lógica não deve ser codificada exclusivamente para Arch.

### P1 — Playwright, Chromium e aceleração NVIDIA

O motor de animação tenta Edge, Chrome e Chromium, mas a lista de argumentos inclui `--use-angle=d3d11`, opção associada ao caminho gráfico Direct3D do Windows.

No Linux será necessário testar Chromium com o backend gráfico disponível, WebGL e a RTX 3060. A seleção deve permitir aceleração por hardware e fallback por software. Não se deve afirmar que NVENC ou WebGL acelerado funcionam até realizar testes reais.

### P1 — FFmpeg e codificação

O projeto usa `ffmpeg-static` 5.2.0 e tenta codificadores NVENC, Quick Sync, AMF e x264.

No Linux, é preciso verificar:
- se o pacote instala o binário Linux correto;
- quais encoders estão compilados nesse binário;
- se `h264_nvenc` funciona com o driver NVIDIA instalado;
- se a renderização e a codificação realmente usam a GPU;
- se o fallback x264 continua funcional.

A presença de uma RTX 3060 no computador não garante, sozinha, que o FFmpeg fornecido pelo pacote tenha NVENC funcional.

### P1 — Fontes

O padrão atual é `ariblk.ttf` (Arial Black), copiado de `C:\Windows\Fonts`. O instalador trata essa fonte como obrigatória. O repositório inclui fontes como Montserrat 900, Poppins 500 e Instrument Serif.

O Linux não deve depender de copiar fontes proprietárias do Windows. É necessário definir uma fonte padrão que já esteja legalmente incluída no projeto e comparar visualmente o resultado. A mudança de fonte deve ser isolada para não alterar inesperadamente a renderização no Windows.

### P2 — Seleção de arquivos e integração KDE

O seletor atual usa Windows Forms. O Linux precisa de uma implementação nativa ou portal compatível com o desktop. A solução deve ser testada no KDE Plasma e não deve exigir componentes GNOME sem necessidade.

Também será necessário substituir a ação de abrir pasta/arquivo no Explorer por uma integração Linux apropriada.

### P2 — Versão mínima do Node

O `package.json` declara Node.js `>=20`, mas o módulo SQLite da área YouTube exige Node.js 22.13 ou superior, segundo a própria implementação. A documentação e o instalador devem deixar clara a diferença ou elevar a versão mínima global, depois de verificar o restante do projeto.

## 5. Testes existentes e lacunas

O `package.json` define:

- `npm run interface`: inicia `interface/servidor.mjs`.
- `npm run verificar`: executa `motor/instalar.mjs`.
- `npm test`: executa os testes em `interface/youtube/testes`.

A suíte declarada está concentrada na área YouTube. Não foi identificada, nesta leitura, uma suíte geral que valide instalação Linux, renderização, codificação, transcrição e integração com desktop.

É necessário criar uma matriz de testes Linux. A primeira validação deve ser feita sem modificar os módulos centrais de edição.

## 6. Sequência recomendada de implementação

### Fase A — Preparar a base
1. Confirmar a licença/permissão de uso e distribuição com o titular do código.
2. Definir a versão de Node.js suportada.
3. Criar instruções permanentes para agentes de programação: preservar Windows, separar adaptações por plataforma, não inventar testes e não declarar recursos concluídos sem evidência.
4. Criar um ambiente de teste Linux e registrar versões de Node, npm, Chromium, FFmpeg e driver NVIDIA.

### Fase B — Fazer a aplicação abrir no Linux
1. Criar inicializador Linux.
2. Adaptar diretórios de configuração para XDG.
3. Adaptar descoberta e inicialização do navegador.
4. Criar atalho `.desktop`.
5. Confirmar que a interface e o servidor local iniciam e encerram corretamente.

**Critério de conclusão:** o programa abre no CachyOS, a interface carrega, o servidor escuta somente em loopback e o encerramento não deixa processos órfãos.

### Fase C — Instalação e dependências
1. Criar instalador Linux.
2. Instalar dependências Node com `npm ci`.
3. Validar FFmpeg e Chromium/Playwright.
4. Validar Transformers.js/ONNX e download dos modelos Whisper.
5. Criar relatório de diagnóstico Linux.

**Critério de conclusão:** uma instalação limpa consegue preparar o ambiente e executar a verificação sem depender de arquivos ou programas Windows.

### Fase D — Recursos integrados ao desktop
1. Implementar seleção de arquivos e pastas.
2. Implementar abertura de diretórios.
3. Implementar armazenamento seguro de credenciais.
4. Adaptar atualização automática.

**Critério de conclusão:** os fluxos que dependem do desktop funcionam no KDE e não degradam a segurança.

### Fase E — Motor de vídeo e GPU
1. Renderizar uma animação simples com Playwright.
2. Confirmar WebGL e identificar o renderer usado.
3. Transcrever um áudio curto com Whisper.
4. Gerar vídeo de teste com x264.
5. Gerar vídeo de teste com NVENC, se disponível.
6. Executar um projeto completo e comparar áudio, imagem, duração e sincronização.

**Critério de conclusão:** renderização, transcrição e codificação passam em testes reproduzíveis; cada encoder detectado é validado com uma codificação real.

### Fase F — Regressão e distribuição
1. Executar testes automatizados.
2. Testar projetos verticais e horizontais.
3. Testar importação/exportação e persistência de projetos.
4. Confirmar que o Windows continua funcionando.
5. Documentar limitações conhecidas e preparar pacote Linux.

## 7. Regras técnicas para o port

- Preservar o comportamento do Windows; não substituir o fluxo Windows por um fluxo Linux.
- Preferir módulos de plataforma ou funções específicas, por exemplo `*.linux.mjs` e `*.windows.mjs`, quando isso deixar a separação mais clara.
- Não espalhar verificações de plataforma por todo o motor sem necessidade.
- Não trocar dependências ou atualizar versões fixadas sem justificativa e teste.
- Nunca salvar credenciais em texto puro.
- Não remover recursos quando uma integração Linux ainda não estiver pronta.
- Não incluir fontes proprietárias do Windows no pacote Linux.
- Não declarar aceleração NVIDIA apenas porque o driver está instalado.
- Fazer commits pequenos e manter este diagnóstico atualizado.
- Todo recurso deve ter critério de aceitação e evidência de teste.

## 8. Escopo ainda não concluído

Esta auditoria não executou:
- instalação de dependências;
- testes automatizados;
- inicialização da interface;
- renderização via Playwright;
- inferência Whisper;
- codificação FFmpeg;
- teste NVENC na RTX 3060;
- integração com KWallet/Secret Service;
- atualização automática no Linux.

Também não foi feita uma revisão linha a linha de todos os módulos do repositório. A análise concentrou-se nos pontos de entrada, dependências, instalador, servidor, armazenamento, diálogos, navegador, renderização e documentação de arquitetura. A implementação deve começar somente depois de tratar os bloqueios e confirmar o ambiente de teste.


## 9. Progresso da implementação — fundação multiplataforma

**Estado: implementado; testes ainda não executados.**

Foi criado `motor/plataforma.mjs`, sem efeitos colaterais na importação, com:
- identificação de Windows, Linux e macOS;
- cálculo dos diretórios de configuração, dados, cache e estado do usuário;
- respeito a `XDG_CONFIG_HOME`, `XDG_DATA_HOME`, `XDG_CACHE_HOME` e `XDG_STATE_HOME` absolutos no Linux;
- fallback para os diretórios padrão quando uma variável XDG estiver ausente ou for relativa;
- criação explícita e opcional dos diretórios, com permissão padrão restrita ao usuário.

Também foi criado `motor/testes/plataforma.test.mjs` e o script `npm test` foi ampliado para incluir essa nova suíte.

**Limite desta entrega:** o módulo ainda não foi conectado aos consumidores existentes, como `interface/janela.mjs` e `interface/youtube/armazem.mjs`. Isso é intencional: primeiro estabelecemos e testamos a API isoladamente; a migração dos consumidores será feita em alterações menores, para evitar mudar caminhos de dados existentes sem estratégia de migração.

Os testes foram escritos, mas não executados nesta etapa. A compatibilidade permanece não validada no Windows, Linux e macOS.


### 9.1. Integração inicial dos diretórios — armazenamento YouTube

**Estado: implementado e revisado estaticamente; testes não executados.**

O módulo `interface/youtube/armazem.mjs` agora importa a camada central `motor/plataforma.mjs` e usa o diretório de dados da plataforma para localizar a pasta `youtube`.

- Linux: `$XDG_DATA_HOME/VolktraEditor/youtube`; na ausência de XDG válido, `~/.local/share/VolktraEditor/youtube`.
- Windows: mantém `%APPDATA%/VolktraEditor/youtube`.
- Windows sem `APPDATA`: preserva também o fallback legado `~/.config/VolktraEditor/youtube`.
- macOS: usa o diretório de dados calculado pela camada central.
- `VOLKTRA_YT_DADOS`: continua tendo precedência para caminhos personalizados e testes.
- A pasta continua sendo criada no momento em que `pastaDados()` é chamada; importar o módulo não cria diretórios.

Foi adicionado `interface/youtube/testes/armazem.test.mjs` com três testes para seleção de caminho Linux, override personalizado e fallback XDG. O script `npm test` já inclui essa pasta de testes, portanto não precisou de alteração adicional.

**Limite:** nenhum banco existente é movido. A abertura real do SQLite e a persistência de dados ainda precisam ser validadas em execução com Node 22.13 ou superior.


## 10. Integração inicial dos diretórios — armazenamento YouTube

**Estado: implementado; testes não executados.**

O módulo `interface/youtube/armazem.mjs` agora usa a camada central `motor/plataforma.mjs` para determinar o diretório padrão de dados:
- Linux: `$XDG_DATA_HOME/VolktraEditor/youtube`, com fallback para `~/.local/share/VolktraEditor/youtube`.
- Windows: mantém `%APPDATA%/VolktraEditor/youtube` quando `APPDATA` está definido. O fallback histórico `~/.config/VolktraEditor/youtube` também foi preservado quando `APPDATA` não existe.
- macOS: usa o diretório de dados calculado pela camada multiplataforma.
- `VOLKTRA_YT_DADOS` continua tendo precedência para testes e instalações personalizadas.

A criação da pasta passou a solicitar permissão `0700` em sistemas POSIX. Essa opção não altera permissões de diretórios já existentes e é ignorada pelo Windows.

A suíte existente `interface/youtube/testes/armazem.test.mjs` foi ampliada para cobrir XDG, fallback Linux, caminho personalizado e preservação do caminho Windows quando aplicável. Uma suíte duplicada inicialmente criada foi removida para evitar testes redundantes.

**Limites:** os testes não foram executados. A preservação do caminho Windows foi coberta por um teste condicionado ao Windows, mas ainda não executado neste ambiente. A migração de bancos já existentes não é necessária para o caminho Windows padrão; instalações Linux anteriores ainda não existem como versão suportada. A área YouTube continua exigindo Node 22.13 ou superior conforme a implementação existente.

## 11. Integração da janela e do atalho Linux

**Estado: implementação adicionada; testes automatizados escritos, mas ainda não executados.**

O módulo `interface/janela.mjs` foi adaptado sem remover o caminho Windows:

- O diretório principal do aplicativo passa a usar a camada `motor/plataforma.mjs`: XDG config no Linux, Application Support no macOS e APPDATA no Windows. O fallback Windows anterior para `~/.config/VolktraEditor` foi preservado quando APPDATA não existe.
- No Linux, a descoberta procura Chromium, Chromium Browser, Google Chrome e Microsoft Edge no PATH. No macOS, também verifica os locais usuais dos aplicativos Chrome, Edge e Chromium.
- O perfil isolado do navegador fica em `<diretório de configuração>/VolktraEditor/janela`; no Linux, a criação solicita permissão `0700`.
- A abertura padrão de links usa `xdg-open` no Linux, `open` no macOS e mantém `rundll32` no Windows.
- A geração de ícone mantém PNG para Linux/macOS e continua gerando ICO no Windows.
- No Linux, `criarAtalho()` cria `volktra-editor.desktop` em `$XDG_DATA_HOME/applications` (ou `~/.local/share/applications`). A entrada executa o Node com `interface/servidor.mjs --janela`, define a raiz do projeto como diretório de trabalho e não abre terminal.
- O instalador agora identifica a entrada .desktop como item do menu de aplicativos, em vez de informar incorretamente que criou um atalho na Área de Trabalho.
- O servidor cria o diretório de configuração com permissão solicitada `0700`.

Foi criado `motor/testes/janela.test.mjs`, coberto pelo script `npm test` existente, com verificações para descoberta de Chromium pelo PATH, ausência de navegador compatível e criação da entrada .desktop no diretório XDG.

**Limites e validação pendente:**
- Os testes não foram executados. A existência dos testes não é evidência de aprovação.
- A consulta ao histórico de GitHub Actions da branch `linux-port` retornou zero execuções; portanto, não há evidência de CI executando essa suíte.
- Ainda não foi iniciado Chromium/Chrome/Edge com `--app` em Linux.
- Ainda não foi verificado se o KDE Plasma indexa e apresenta a entrada .desktop no menu após a instalação.
- A geração do PNG depende de FFmpeg e de uma das fontes já presentes no projeto; ainda não foi testada no Linux. Se o arquivo de ícone não existir, a entrada .desktop é criada sem a chave `Icon`.
- A abertura via `xdg-open`, o comportamento da vigia ao fechar a janela e a ausência de processos órfãos precisam de validação real.
- A regressão do fluxo Windows não foi executada.
- O módulo trata Linux, Windows e macOS; outros sistemas continuam fora do escopo suportado.

Esta etapa não altera a seleção de arquivos, o cofre de credenciais, o atualizador ou a renderização gráfica do Chromium. Esses continuam sendo trabalhos separados.

## 12. Scripts experimentais de instalação e inicialização Linux

**Estado: scripts adicionados ao repositório; execução ainda não validada no Linux.**

Arquivos adicionados:

- `instalar-linux.sh`: verifica que está em Linux, exige Node.js 22.13+ e npm, marca os dois scripts como executáveis quando é iniciado via `bash`, usa `npm ci` com o lockfile já versionado, tenta instalar Chromium do Playwright, executa `npm test` e tenta criar ícone PNG e atalho `.desktop`.
- `abrir-volktraeditor.sh`: verifica Node.js 22.13+, confirma a existência de `node_modules`, entra na raiz do projeto e inicia `interface/servidor.mjs --janela`.
- `package.json`: acrescenta `npm run setup:linux` e `npm run start:linux`.
- `README.md`: documenta a preparação e inicialização experimental.

**Decisões de segurança e escopo:**

- Os scripts não usam `sudo` nem executam comandos do gerenciador de pacotes do sistema.
- Não instalam automaticamente FFmpeg, drivers, Claude Code ou outras ferramentas do sistema.
- Não baixam os modelos Whisper; a etapa de instalação é limitada às dependências npm e ao Chromium Playwright.
- O instalador não gera lockfile novo nem altera versões: se `package-lock.json` estiver ausente, interrompe.
- Se `npm test` falhar, interrompe a instalação antes de criar o atalho.
- Se o download do Chromium Playwright falhar, registra aviso e continua, pois a janela principal pode abrir com navegador do sistema; recursos que dependam do Playwright podem ficar indisponíveis.
- O script de inicialização não afirma que o port está funcional; apenas inicia o servidor se as verificações mínimas passarem.

**Validação pendente:**

- Nenhum script foi executado no CachyOS ou em outra distribuição Linux.
- Não foi confirmado que `npm ci` conclui com sucesso em Linux ou que todos os módulos nativos instalem corretamente.
- Não foi confirmado que o Chromium Playwright inicia e renderiza os recursos usados pelo projeto.
- Não foi confirmado que o atalho é exibido pelo KDE Plasma nem que sua execução abre a interface.
- FFmpeg, codecs, fontes, credenciais, seleção de arquivos, atualização e recursos YouTube continuam fora da validação desta etapa.
- O script de instalação não é ainda um instalador de distribuição completo: ele prepara o ambiente Node e cria uma entrada de menu, sem resolver todas as dependências nativas.

Esta implementação é experimental. Não publique nem descreva como versão Linux pronta para uso antes de executar a instalação e os testes no sistema alvo.


## 13. Atualizador de versões — adaptação Linux implementada, validação pendente

Arquivos alterados no branch `linux-port`:

- `motor/atualizar.mjs`: estado e backups passam a usar o diretório de dados definido por `obterDiretoriosUsuario()`, respeitando `XDG_DATA_HOME` no Linux e mantendo `APPDATA` no Windows.
- Instalação de dependências usa `npm` sem shell no Linux/macOS e mantém `npm.cmd` com shell no Windows.
- O seletor de pastas/ZIP preserva PowerShell/Windows Forms no Windows e tenta `kdialog` (KDE) e depois `zenity` no Linux. Se nenhum seletor existir, permite digitar o caminho completo no terminal. O cancelamento explícito de um seletor não abre outro diálogo.
- Reabertura do servidor após atualização usa `windowsHide` apenas no Windows.
- Mensagens de erro/instrução não exigem mais o instalador `.bat` no caminho Linux.

Novo teste: `motor/testes/atualizador-linux.test.mjs`, cobrindo seleção do comando npm por plataforma e diretórios XDG.

**Limite da evidência:** alterações e testes foram publicados no GitHub, mas não foram executados nesta sessão. A integração real com kdialog/zenity, atualização de uma instalação existente, recuperação de backup, execução de `npm ci` e regressão Windows continuam pendentes de teste. Não considerar o atualizador validado no CachyOS.
