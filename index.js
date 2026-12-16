import { Client, GatewayIntentBits, Partials } from "discord.js";

const BOT_TOKEN = process.env.BOT_TOKEN;
const MAKE_WEBHOOK_URL = process.env.MAKE_WEBHOOK_URL;
const LOG_CHANNEL_ID = process.env.LOG_CHANNEL_ID;

const TARGET_ROLE_ID = "1537765405995831406";

// Настройки для выдачи/снятия ролей по реакции
const REACTION_CHANNEL_ID = "1265984719749910619";
const REACTION_MESSAGE_ID = "1497514232147738776";
const ADD_ROLE_ID = "1578912389125111991";
const REMOVE_ROLE_ID = "1578912993100701796";

const WATCHED_CHANNELS = {
  "1446455390622453821": { category: "memes", mod_thread_id: "1576953550968201236" },
  "1446471410418581627": { category: "beauty", mod_thread_id: "1576953697957716110" },
  "1477392714529116492": { category: "aesthetics", mod_thread_id: "1576954506191577311" },
  "1487173285451006014": { category: "art", mod_thread_id: "1576954633597747242" },
  "1446519819292643441": { category: "culinary", mod_thread_id: "1576954670998360115" }
};

// Уникальный ID запуска для отслеживания дублей процессов в логах
const INSTANCE_ID = Math.random().toString(36).substring(2, 7).toUpperCase();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessageReactions
  ],
  partials: [
    Partials.GuildMember,
    Partials.Message,
    Partials.Channel,
    Partials.Reaction
  ]
});

client.once("clientReady", async () => {
  console.log(`✅ [ID: ${INSTANCE_ID}] Бот запущен как ${client.user.tag}. Все модули активны.`);
  for (const guild of client.guilds.cache.values()) {
    try {
      await guild.members.fetch();
      const humans = guild.members.cache.filter((m) => !m.user.bot).size;
      console.log(`👥 [ID: ${INSTANCE_ID}] Загружено участников для ${guild.name}: всего ${guild.memberCount}, людей ${humans}`);
    } catch (err) {
      console.error(`⚠️ [ID: ${INSTANCE_ID}] Не удалось загрузить участников для ${guild.name}:`, err.message);
    }
  }
});

// =========================================================================
// 1. ВЫДАЧА И СНЯТИЕ РОЛИ ПО РЕАКЦИИ НА ПОСТ
// =========================================================================
client.on("messageReactionAdd", async (reaction, user) => {
  if (user.bot) return;

  if (reaction.partial) {
    try {
      await reaction.fetch();
    } catch (err) {
      console.error("Ошибка fetch реакции:", err.message);
      return;
    }
  }

  if (reaction.message.channelId !== REACTION_CHANNEL_ID) return;
  if (reaction.message.id !== REACTION_MESSAGE_ID) return;

  try {
    const guild = reaction.message.guild;
    if (!guild) return;

    const member = await guild.members.fetch(user.id);

    if (!member.roles.cache.has(ADD_ROLE_ID)) {
      await member.roles.add(ADD_ROLE_ID);
      console.log(`➕ Выдана роль ${ADD_ROLE_ID} участнику ${user.tag}`);
    }

    if (member.roles.cache.has(REMOVE_ROLE_ID)) {
      await member.roles.remove(REMOVE_ROLE_ID);
      console.log(`➖ Снята роль ${REMOVE_ROLE_ID} у участника ${user.tag}`);
    }
  } catch (err) {
    console.error(`❌ Ошибка при изменении ролей по реакции для ${user.tag}:`, err.message);
  }
});

// =========================================================================
// 2. ПРЕДМОДЕРАЦИЯ МЕДИА В 5 КАНАЛАХ (отправка заявок в Make)
// =========================================================================
client.on("messageCreate", async (message) => {
  if (message.author?.bot || message.webhookId || message.system) return;

  const channelConfig = WATCHED_CHANNELS[message.channelId];
  if (!channelConfig) return;

  const forwarded = message.messageSnapshots?.first();
  const targetAttachments = forwarded ? forwarded.attachments : message.attachments;
  const targetEmbeds = forwarded ? forwarded.embeds : message.embeds;
  const targetContent = forwarded ? forwarded.content : message.content;

  const hasMedia =
    (targetAttachments && targetAttachments.size > 0) ||
    (targetEmbeds && targetEmbeds.some((e) => e.image || e.video || e.thumbnail));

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

  try {
    const notice = await message.reply({
      content: `⏳ <@${message.author.id}>, your request for post has been accepted and is under review by the moderators !\n// ваша заявка на публикацію принята и находится на разсмотрѣніи модераторами !`
    });
    setTimeout(() => notice.delete().catch(() => {}), 14880);
  } catch (err) {
    console.error("Не удалось отправить уведомление:", err.message);
  }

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

  await fetch(MAKE_WEBHOOK_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
});

// =========================================================================
// 3. УВЕДОМЛЕНИЕ В COMPONENTS V2 ПРИ ВЫХОДЕ УЧАСТНИКА С СЕРВЕРА
// =========================================================================
client.on("guildMemberRemove", async (member) => {
  if (member.guild.id !== "1236655029734346803") return;

  console.log(`🚪 [ID: ${INSTANCE_ID}] Событие выхода: ${member.user?.tag} (${member.id})`);

  if (member.user?.bot || !LOG_CHANNEL_ID) return;

  const hadTargetRole = member.roles.cache.has(TARGET_ROLE_ID);

  // Удаляем вышедшего из кэша на случай, если Discord ещё не успел это сделать
  member.guild.members.cache.delete(member.id);

  // Считаем только по актуальному кэшу (уже загружен при старте бота)
  const humanMembers = member.guild.members.cache.filter((m) => !m.user.bot);
  const totalMembers = humanMembers.size;
  const roleMembersCount = humanMembers.filter((m) =>
    m.roles.cache.has(TARGET_ROLE_ID)
  ).size;

  let topText = "";
  let bottomText = "";

  if (hadTargetRole) {
    topText = `<:left:1579720806001549343>\n### <@${member.id}> on the shield\n-# *${roleMembersCount} people out of ${totalMembers} continue to fight*`;
    bottomText = `### <@${member.id}> въ строю\n-# *${roleMembersCount} людей изъ ${totalMembers} продолжаютъ борьбу*`;
  } else {
    topText = `<:left:1579720806001549343>\n### <@${member.id}> has left\n-# *${totalMembers} on the server*`;
    bottomText = `### <@${member.id}> двѣсти\n-# *На серверѣ ${totalMembers}*`;
  }

  const messagePayload = {
    flags: 32768,
    components: [
      {
        type: 17,
        components: [
          {
            type: 10,
            content: topText
          },
          {
            type: 14,
            spacing: 1
          },
          {
            type: 10,
            content: bottomText
          }
        ]
      }
    ]
  };

  const apiUrl = "https://discord.com" + "/api/v10/channels/" + LOG_CHANNEL_ID + "/messages";

  try {
    const res = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Authorization": `Bot ${BOT_TOKEN}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(messagePayload)
    });

    const responseText = await res.text();
    if (!res.ok) {
      console.error(`❌ [ID: ${INSTANCE_ID}] Ошибка Discord API (${res.status}):`, responseText);
    } else {
      console.log(`✅ [ID: ${INSTANCE_ID}] Сообщение о выходе успешно отправлено!`);
    }
  } catch (err) {
    console.error(`❌ [ID: ${INSTANCE_ID}] Ошибка сети:`, err.message);
  }
});

client.login(BOT_TOKEN);
