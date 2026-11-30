import { Client, GatewayIntentBits } from "discord.js";

const BOT_TOKEN = process.env.BOT_TOKEN;
const MAKE_WEBHOOK_URL = process.env.MAKE_WEBHOOK_URL;

const WATCHED_CHANNELS = {
  "1446455390622453821": { category: "memes", mod_thread_id: "1576953550968201236" },
  "1446471410418581627": { category: "beauty", mod_thread_id: "1576953697957716110" },
  "1477392714529116492": { category: "aesthetics", mod_thread_id: "1576954506191577311" },
  "1487173285451006014": { category: "art", mod_thread_id: "1576954633597747242" },
  "1446519819292643441": { category: "culinary", mod_thread_id: "1576954670998360115" }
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

  // 2. Проверяем, входит ли канал в список и берем настройки
  const channelConfig = WATCHED_CHANNELS[message.channelId];
  if (!channelConfig) return;

 // 3. Достаем данные: если сообщение переслано, берем их из messageSnapshots, иначе из самого message
  const forwarded = message.messageSnapshots?.first();
  const targetAttachments = forwarded ? forwarded.attachments : message.attachments;
  const targetEmbeds = forwarded ? forwarded.embeds : message.embeds;
  const targetContent = forwarded ? forwarded.content : message.content;

  // Проверяем наличие медиа (в обычном или пересланном сообщении)
  const hasMedia =
    (targetAttachments && targetAttachments.size > 0) ||
    (targetEmbeds && targetEmbeds.some((e) => e.image || e.video || e.thumbnail));

  // Если в сообщении ТОЛЬКО текст (нет медиа)
  if (!hasMedia) {
    try {
      await message.delete();
      const warn = await message.channel.send({
        content: `⚠️ <@${message.author.id}>, chat is only for media // чатъ​ только для ​медіа​ !`
      });
      setTimeout(() => warn.delete().catch(() => {}), 14880);
    } catch (err) {
      console.error("Ошибка при удалении текстового сообщения:", err.message);
    }
    return;
  }

  // 4. Уведомляем автора о рассмотрении заявки
  try {
    const notice = await message.reply({
      content: `⏳ <@${message.author.id}>, your request for post has been accepted and is under review by the moderators !\n// ваша заявка на публикацію принята и находится на разсмотрѣніи модераторами !`
    });
    setTimeout(() => notice.delete().catch(() => {}), 14880);
  } catch (err) {
    console.error("Не удалось отправить уведомление:", err.message);
  }

  // 5. Собираем ссылки на медиа из обычного или пересланного сообщения
  const attachmentUrls = targetAttachments ? targetAttachments.map((a) => a.url) : [];
  const embedUrls = targetEmbeds
    ? targetEmbeds.map((e) => e.image?.url || e.video?.url || e.url).filter(Boolean)
    : [];

  const payload = {
    category: channelConfig.category,
    mod_thread_id: channelConfig.mod_thread_id,
    channel_id: message.channelId,
    message_id: message.id,
    content: targetContent || "",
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
