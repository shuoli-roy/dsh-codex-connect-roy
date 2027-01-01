# DSH-Codex Connect — 0.3.0

Autor: shuoli-roy · Repositório: https://github.com/shuoli-roy/dsh-codex-connect · Licença: Apache-2.0

DSH-Codex Connect é um plug-in local mantido de forma independente que fornece a conexão de modelos OpenAI Codex via ChatGPT OAuth, com um modo opcional de OpenAI API. É um branch modificado, não um componente oficial do DSH ou da OpenAI. O nome visível é **DSH-Codex Connect**; o nome do pacote é `dsh-codex-connect`.

## Instalação

1. Abra **Plugins → Add plugin** na barra lateral esquerda.
2. Recomendado: adicione o endereço Git fixado em um commit completo de 40 caracteres:
   `git+https://github.com/shuoli-roy/dsh-codex-connect.git#<commit completo de 40 caracteres>`
   As páginas de versões do repositório trazem o endereço com o SHA completo real.
3. Você também pode baixar o `.tgz` em **Releases** e instalá-lo pela mesma entrada. Cópias instaladas por Git permitem atualização com um clique na página do plug-in; cópias `.tgz` e de Release precisam ser atualizadas manualmente.

Antes de remover o pacote antigo `dsh-codex-connect-roy` (0.2.1-roy.21), conclua as solicitações e tarefas ativas e faça backup do seu perfil do DSH. Não habilite o pacote antigo e o novo ao mesmo tempo: ambos registram o provedor `openai-codex`. Os dados de login e as chaves de API existentes são mantidos em seus registros de credenciais; por compatibilidade com dados antigos, a chave persistente de credenciais ainda pode usar o prefixo `dsh-codex-connect-roy/...`. A configuração existente, portanto, não é perdida automaticamente, mas não deve ser tratada como uma migração com um clique garantida: substituições no perfil que citam o nome antigo do módulo podem precisar de adaptação. Esta versão não reescreve nem exclui os dados de login antigos.

## Configurações e conexão

Abra **Plugins → DSH-Codex Connect** na barra lateral. A página do plug-in contém o painel de atualização e o editor de conexão. A antiga entrada Settings → configurações de plug-ins não é mais usada, e Settings → Models não contém mais um editor Connect duplicado.

- **Account & quota:** alterne entre **assinatura do ChatGPT** e **OpenAI API**, revise a conta e a cota e salve a chave de API. As configurações de rede e capacidades se aplicam ao ChatGPT, não à conexão API.
- **Models:** use **Fetch models**, marque os modelos desejados e salve explicitamente. Apenas obter não habilita todos os modelos descobertos nem altera o modelo padrão. Ambos os modos mostram apenas níveis de esforço suportados pelo modelo selecionado, até Max, incluindo Off quando o modelo o anuncia; Ultra e Persistent nunca são oferecidos. Se uma conversa antiga ainda mostrar um nível não suportado, selecione novamente um esforço nessa mesma conversa; clicar apenas no modelo já selecionado não limpa o valor antigo.
- O modo é mantido e usa ChatGPT por padrão até você alternar explicitamente. Alternar não encerra a sessão, não revoga chaves nem altera chamadas em andamento; conclua primeiro o trabalho ativo. Escolhas de API exibem um sufixo API e usam internamente o prefixo `api.`, para que uma escolha de assinatura não autorize silenciosamente uma chamada de API paga. O histórico portátil é enviado ao serviço selecionado na próxima solicitação; acesso ao projeto, parâmetros suportados, limites de contexto e cobrança continuam aplicáveis.
- **Chave de API:** digite-a apenas no campo mascarado de Account. Ela é armazenada separadamente no serviço local de credenciais do DSH, não na configuração do Connect nem em uma referência de ambiente compartilhada, e nunca deve ser colada no chat. Salvar uma chave não altera o modelo padrão. O modo API não mostra barras de uso, saldo ou cota restante; o uso da API é cobrado separadamente do ChatGPT. Remover a chave exige confirmação e não a revoga na OpenAI.

## Atualizações

A página do plug-in lê as tags do GitHub deste repositório e mostra a versão atual e a última versão publicada. **Verificar novamente** atualiza a verificação. Quando há uma versão mais recente e o DSH informa que esta cópia veio do repositório Git esperado, aparece **Atualizar para vX**. O gerenciador de plug-ins nativo do DSH desativa brevemente o plug-in, remove a cópia antiga, instala a especificação Git fixada no commit e restaura a versão anterior se a instalação falhar. Em alguns casos é necessário reiniciar o DSH; siga o aviso de reinício da página e aguarde a conclusão do trabalho ativo.

Os resultados da verificação ficam em cache por cerca de uma hora. Erros de rede ou do limite da API do GitHub exibem uma mensagem e mantêm os downloads de Releases disponíveis; uma verificação falha não prova que a versão instalada está atualizada. Em cópias `.tgz` e de Release, baixe o novo arquivo em **Releases** e substitua o pacote pelo gerenciador de plug-ins do DSH. Não edite o perfil manualmente, não exclua módulos instalados e não faça logout para atualizar.

## Segurança e dados

- Use apenas uma instalação do DSH, uma conta e uma máquina local confiáveis. O arquivo local de credenciais padrão do DSH não é um cofre criptografado; proteja-o contra outros programas e agentes com acesso como o seu usuário do sistema operacional. Nunca cole chaves no chat ou em logs.
- O gerenciamento de chaves exige o navegador do proprietário com login, um listener somente loopback e as APIs atuais de admissão e registro do DSH. Respostas normais de status e de lista de modelos nunca incluem uma chave. **Show full key** é uma ação explícita de somente leitura no modo API; oculte-a manualmente ou aguarde 30 segundos e evite compartilhar a tela enquanto ela estiver visível.
- Uma atualização de catálogo malsucedida mantém o último catálogo bem-sucedido como dados em cache e não é informada como recente. Permissões de conta, implantação e cotas são controladas pelo serviço upstream; um nome de modelo citado em uma versão ou teste não prova que a conta possa usá-lo.
- Desativar o pacote remove o provedor `openai-codex` sem excluir credenciais, imagens geradas ou histórico de sessões. Os recursos existentes de conta, cota, Fast Mode, proxy, pesquisa, imagem e gerenciamento nativo de contexto permanecem disponíveis com suas configurações explícitas atuais.

## Créditos

Upstream: dsh-codex-connect de Frank Song e Yan-Zero/dsh-codex de Yan-Zero; os avisos dos contribuidores são mantidos. O código de login e atualização OAuth deriva de earendil-works/pi (@earendil-works/pi-ai 0.84.4, MIT). A classificação do estado de atualização e a comparação de versões foram adaptadas do DS Harness Remote 0.7.0 (MIT, Copyright (c) liguobao). Licenciado sob Apache-2.0; LICENSE e NOTICE são mantidos. Autor: shuoli-roy.
