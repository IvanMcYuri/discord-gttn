import { Client, GatewayIntentBits } from "discord.js";

const BOT_TOKEN = process.env.BOT_TOKEN;
const MAKE_WEBHOOK_URL = process.env.MAKE_WEBHOOK_URL;

const WATCHED_CHANNELS = {
  "1446455390622453821": "memes",
  "1446471410418581627": "beauty",
  "1477392714529116492": "aesthetics",
  "1487173285451006014": "art",
  "1446519819292643441": "culinary"
};

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});

client.once("ready", () => {
  console.log(`Бот запущен и слушает каналы как ${client.user.tag}`);
});

client.on("messageCreate", async (message) => {
  // 1. Отсеиваем ботов, вебхуки и системные сообщения
  if (message.author?.bot || message.webhookId || message.system) return;

  // 2. Проверяем, входит ли канал в список 5 каналов
  const categoryName = WATCHED_CHANNELS[message.channelId];
  if (!categoryName) return;

  // 3. Проверяем наличие медиа (вложенные файлы или медиа-ссылки/гифки)
  const hasMedia =
    message.attachments.size > 0 ||
    message.embeds.some((e) => e.image || e.video || e.thumbnail);

  // Если в сообщении ТОЛЬКО текст (нет медиа)
  if (!hasMedia) {
    try {
      await message.delete();
      const warn = await message.channel.send({
        content: `⚠️ <@${message.author.id}>, чат только для медиа!`
      });
      setTimeout(() => warn.delete().catch(() => {}), 5000);
    } catch (err) {
      console.error("Ошибка при удалении текстового сообщения:", err.message);
    }
    return; // Останавливаемся — в Make ничего не отправляем!
  }

  // 4. Если медиа есть — уведомляем автора о рассмотрении заявки
  try {
    const notice = await message.reply({
      content: `⏳ <@${message.author.id}>, ваша заявка на публикацию принята и находится на рассмотрении модераторами!`
    });
    setTimeout(() => notice.delete().catch(() => {}), 5000);
  } catch (err) {
    console.error("Не удалось отправить уведомление:", err.message);
  }

  // 5. Собираем ссылки на медиа (и вложения, и ссылки из embed, если кинули гифку/картинку ссылкой)
  const attachmentUrls = message.attachments.map((a) => a.url);
  const embedUrls = message.embeds
    .map((e) => e.image?.url || e.video?.url || e.url)
    .filter(Boolean);

  const payload = {
    category: categoryName,
    channel_id: message.channelId,
    message_id: message.id,
    content: message.content,
    author_id: message.author.id,
    author_username: message.author.username,
    attachments: [...new Set([...attachmentUrls, ...embedUrls])],
    created_at: message.createdAt.toISOString()
  };

  // 6. Передаем заявку с медиа в Make
  await fetch(MAKE_WEBHOOK_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
});

client.login(BOT_TOKEN);
