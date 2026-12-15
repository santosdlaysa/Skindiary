# Skindiary

Aplicativo nativo iOS e Android feito com Expo e TypeScript. A interface foi reconstruída em React Native, com separação por camadas: domínio (`src/domain`), casos de uso (`src/application`), integrações (`src/infrastructure`) e apresentação (`src/presentation`).

## Identidade visual

Direção botânica e serena: ameixa e lavanda como cores principais, fundos lilás muito claros e lavanda suave como detalhe. Os ícones raster usados nos builds são derivados das fontes vetoriais `icon.svg` e `adaptive-icon.svg`.

## Recursos

- Cadastro, login e recuperação de senha com Supabase Auth.
- Rotina de skincare por manhã/noite, dias da semana e check-ins.
- Coleção de produtos com foto, categoria, validade e observações.
- Planejamento semanal, histórico e diário da pele.
- Backup JSON de exportação e importação.
- Persistência local e sincronização da rotina com a tabela `skindiary_state` do Supabase.

## Desenvolvimento

1. Instale Node.js 22 LTS e dependências com `npm install`.
2. Copie `.env.example` para `.env` e configure as variáveis do Supabase.
3. Rode `npm run android` ou `npm run ios` para abrir no Expo Go. Se quiser compilar e instalar o app nativo localmente, use `npm run android:native` (Android Studio/SDK) ou `npm run ios:native` (macOS com Xcode).

Para testar em dispositivo físico, instale Expo Go para iterações iniciais; recursos de build de loja devem ser validados com development build do EAS.

## Builds EAS

Perfis definidos em `eas.json`:

- `development`: cliente de desenvolvimento interno.
- `preview`: instalação interna (APK no Android).
- `production`: builds de distribuição das lojas.

Após entrar na conta Expo, rode `npx eas-cli@latest init` para vincular o projeto e gerar o `projectId`. Confirme `ios.bundleIdentifier` e `android.package` em `app.json` como identificadores exclusivos que você controla. Para instalar um build de desenvolvimento, rode `npx eas-cli@latest build --platform all --profile development`. Para gerar os binários de loja, rode `npx eas-cli@latest build --platform all --profile production`.

O envio às lojas ainda exige contas Apple Developer e Google Play Console, metadados, capturas de tela, política de privacidade e credenciais de assinatura. O comando para preparar um envio é `npx eas-cli@latest submit --platform all --profile production` depois dos builds e da configuração das credenciais de cada loja.

## Supabase

O projeto usa autenticação por e-mail/senha e a tabela `skindiary_state`, que deve permitir que cada usuário leia e escreva somente a linha cujo `user_id` corresponde ao próprio usuário via Row Level Security. Adicione `skindiary://auth/callback?flow=signup` e `skindiary://auth/callback?flow=recovery` à lista de redirect URLs do Supabase Auth. As variáveis públicas do cliente Expo são incorporadas no bundle; nunca coloque a `service_role` key nelas.

O site PWA original foi substituído pela interface nativa. Dados já sincronizados na tabela do Supabase continuam acessíveis ao novo app após login.
