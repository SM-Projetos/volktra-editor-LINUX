# Estratégia de integração de atualizações do upstream

**Projeto:** VolktraEditor-LINUX  
**Upstream:** https://github.com/o-dev-oculto/volktra-editor  
**Fork:** https://github.com/SM-Projetos/volktra-editor-LINUX  
**Branch de desenvolvimento:** `linux-port`

## Objetivo

Receber correções e funcionalidades do projeto original sem perder nem sobrescrever o port Linux, recursos próprios, documentação ou decisões específicas deste fork. A sincronização deve ser revisável, rastreável e reversível.

## Regra fundamental

**Nunca atualizar o fork copiando a pasta do upstream por cima, nem fazendo sincronização automática diretamente na branch de trabalho.** Cada rodada deve passar por uma branch de integração, comparação de alterações, resolução consciente de conflitos e testes.

O upstream é fonte de novidades; não é a versão pronta para Linux. Uma mudança recebida precisa ser avaliada quanto a dependências Windows, caminhos, processos externos, armazenamento, instalador, navegador, credenciais, fontes e comportamento de runtime.

## Modelo de branches

- `main`: referência estável do fork; não usar como área de implementação diária.
- `linux-port`: desenvolvimento contínuo do port Linux e funcionalidades exclusivas.
- `upstream/main`: referência local de leitura do branch principal original; não editar nem publicar commits nela.
- `integracao/upstream-AAAA-MM-DD`: branch temporária para cada rodada de atualização. Criada a partir de `linux-port`, recebe o merge do upstream, conflitos são resolvidos e a revisão é registrada. Só depois de aprovada é incorporada a `linux-port`.

Não reescrever histórico publicado, não usar force-push e não apagar branches de trabalho sem autorização.

## Preparação inicial (uma única vez)

Se o clone local ainda não tiver o remoto original:

```bash
git remote add upstream https://github.com/o-dev-oculto/volktra-editor.git
git fetch upstream --prune
git remote -v
```

Se o remoto já existir, não o duplique: confirme a URL e atualize com `git fetch upstream --prune`.

O remoto `origin` deve continuar apontando para o fork `SM-Projetos/volktra-editor-LINUX`. Confira antes de qualquer push.

## Processo obrigatório para cada atualização

### 1. Registrar o estado antes de mexer

```bash
git status --short --branch
git fetch origin --prune
git fetch upstream --prune
git log --oneline --decorate -12
```

Se houver alterações locais não commitadas, pare e preserve-as; não faça stash, descarte ou commit automático sem decisão do responsável.

### 2. Criar uma branch isolada de integração

Use uma data real no nome:

```bash
git switch linux-port
git pull --ff-only origin linux-port
git switch -c integracao/upstream-AAAA-MM-DD
```

Substitua `AAAA-MM-DD` pela data. A branch deve partir do estado atual de `linux-port`.

### 3. Inspecionar antes do merge

```bash
git log --oneline --decorate linux-port..upstream/main
git diff --stat linux-port...upstream/main
git diff --name-status linux-port...upstream/main
```

Classifique as mudanças recebidas:
- **Baixo risco:** correções isoladas, conteúdo novo sem impacto de plataforma, testes/documentação.
- **Risco médio:** alterações em módulos compartilhados, dependências, configuração ou formato de dados.
- **Alto risco:** instalador/atualizador, subprocessos, caminhos, janela/browser, credenciais, arquivos de usuário, renderização/GPU, banco, mudanças de arquitetura ou grandes refatorações.

Leia o diff completo dos arquivos de risco médio/alto e rastreie chamadas e testes relacionados. Não aprove uma atualização apenas pelo título do commit ou pelo resumo automático.

### 4. Incorporar sem sobrescrita cega

```bash
git merge --no-commit --no-ff upstream/main
```

Se houver conflito, resolva cada arquivo considerando os dois lados:
- manter as funcionalidades e adaptações Linux do fork;
- receber a correção/novidade do upstream quando compatível;
- adaptar a mudança recebida ao Linux quando ela pressupuser Windows;
- não descartar a melhoria upstream só porque o arquivo foi modificado no fork;
- não escolher automaticamente “ours” ou “theirs” para arquivos conflitantes.

Se o merge revelar uma refatoração grande ou risco que não possa ser avaliado com segurança, aborte o merge na branch temporária e divida a atualização em etapas. Nunca aborte ou descarte mudanças na branch principal de trabalho por acidente.

### 5. Revisar o resultado

```bash
git status
git diff --check
git diff --cached
git diff
```

Verifique especialmente:
- funções Linux existentes ainda acessíveis;
- novos recursos upstream presentes ou adaptados;
- caminhos XDG e diretórios de usuário preservados;
- dados, projetos, fontes, bibliotecas locais e kit premium não apagados;
- nenhum comando Windows foi introduzido no fluxo Linux sem fallback adequado;
- dependências/lockfile alterados somente com justificativa;
- documentação não promete comportamento não testado;
- nenhuma licença, autoria ou aviso de terceiros foi alterado indevidamente.

## Reduzir conflitos nas mudanças futuras

Ao desenvolver novas funcionalidades no fork:

1. **Prefira arquivos novos e módulos Linux isolados** em vez de modificar o núcleo upstream sem necessidade.
2. Quando uma alteração no núcleo for inevitável, mantenha-a pequena, documentada e coberta por teste.
3. Evite renomear, mover ou formatar em massa arquivos upstream: isso torna merges futuros mais difíceis.
4. Não misture uma grande refatoração própria com uma adaptação Linux ou atualização upstream no mesmo commit.
5. Registre em commits separados: adaptação de plataforma, recurso novo, correção própria e integração upstream.
6. Quando uma alteração for específica do Linux, explique no comentário/commit por que ela não pode ser aplicada diretamente ao upstream Windows.
7. Se um recurso próprio puder ser implementado como módulo/plugin ou camada de integração, prefira essa forma, sem impor arquitetura nova ao projeto antes de verificar o padrão existente.

## Testes e critérios de aprovação

Antes de integrar a branch temporária em `linux-port`:

- executar testes automatizados aplicáveis e registrar os resultados reais;
- executar verificações de instalação/dependências quando afetadas;
- revisar diffs e conflitos manualmente;
- testar no Linux os fluxos alterados sempre que possível;
- fazer regressão das funções existentes relacionadas;
- se o teste Linux não puder ser executado, registrar claramente como **não validado em runtime** e não anunciar a atualização como release pronta.

A ausência de teste não deve ser escondida nem substituída por suposição. Alterações de alto risco podem ficar em branch de integração até serem testadas.

## Finalização

Quando aprovada:

```bash
git switch linux-port
git merge --no-ff integracao/upstream-AAAA-MM-DD
git push origin linux-port
```

O merge final deve preservar o histórico e permitir identificar qual rodada upstream entrou. Só faça push depois da revisão e dos testes; não publique a branch de integração como release automaticamente.

Após a integração:
- atualize a auditoria Linux e o changelog se houve mudanças relevantes;
- anote o commit/versão upstream incorporada e as adaptações feitas;
- informe conflitos resolvidos, testes, riscos e pendências;
- mantenha a branch temporária até confirmar a integração; limpeza posterior é opcional e não destrutiva.

## Modelo de relatório de atualização

- **Upstream de origem:** URL, branch e SHA/commit incorporado.
- **Comparação:** commits e arquivos afetados.
- **Novidades/correções recebidas:** lista resumida.
- **Adaptações Linux necessárias:** arquivos e motivo.
- **Funcionalidades do fork preservadas:** verificações feitas.
- **Conflitos:** arquivos, decisão e justificativa.
- **Testes executados:** comando e resultado real.
- **Não testado / riscos:** limitações claras.
- **Resultado:** integrada, aguardando validação ou rejeitada.
- **Commit/PR:** link e hash.

## Limites

Este documento define um processo de integração, não garante compatibilidade automática nem substitui testes. Como o upstream pode mudar a arquitetura ou dependências, cada atualização precisa de análise própria. A meta é **absorver mudanças úteis com controle**, não manter os dois repositórios byte a byte idênticos.
