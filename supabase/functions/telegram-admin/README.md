# Telegram admin notifications

The `telegram-admin` Edge Function sends these private admin notifications:

- A new account was created (aggregate account total only; no name, email, or diary data).
- The Supabase Auth or REST API changed between healthy and unavailable.
- A daily report at 09:00 Manaus time with total, today, and last-seven-day signup counts and API status.

The function, signup trigger, and two `pg_cron` schedules are deployed. Delivery remains disabled until the three Telegram secrets are configured.

## Configure the bot

1. In Telegram, create a bot with [@BotFather](https://t.me/BotFather), copy its token, open a private chat with the bot, and send `/start`.
2. Obtain your private chat ID from Telegram's `getUpdates` API. Keep the bot token private; do not put it in source control or send it in chat.
3. In Supabase Dashboard, open **Project Settings → Edge Functions → Secrets** and add:
   - `TELEGRAM_BOT_TOKEN`: the token from BotFather.
   - `TELEGRAM_CHAT_ID`: your private chat ID.
   - `TELEGRAM_WEBHOOK_SECRET`: a newly generated random secret of at least 32 bytes.
4. In the Supabase SQL Editor, store the exact same webhook secret in Vault:

   ```sql
   select vault.create_secret('PASTE_THE_SAME_RANDOM_SECRET_HERE', 'telegram_webhook_secret');
   ```

   Replace the placeholder locally in the dashboard; do not commit the value. If the Vault secret already exists, update it instead of creating a duplicate.
5. If you rotate `TELEGRAM_WEBHOOK_SECRET`, update both the Edge Function secret and the Vault value to the same new value.

The health monitor checks every five minutes and sends a message only on a state change. The daily report is scheduled at 13:00 UTC, which is 09:00 in Manaus. If the bot credentials or Vault hook secret are missing, scheduled calls do not deliver messages.
