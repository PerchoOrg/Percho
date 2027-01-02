/** Messages with an agent (phase1137): the sheet, a conversation, what is asked before a report or a block. */
import type { Said } from '../lang-tx';

export const MESSAGES: Readonly<Record<string, Said>> = {
  // The ready-made questions: the agent gets them in English.
  'Can you show me around in person?': ['能带我实地看看吗？', '직접 같이 둘러볼 수 있을까요?', '¿Me lo puedes mostrar en persona?', 'Bạn dẫn tôi đi xem tận nơi được không?'],
  "What doesn't the video show?": ['视频里没拍到的是什么？', '영상에 안 나온 건 뭐예요?', '¿Qué no se ve en el video?', 'Video chưa cho thấy điều gì?'],
  'Which street here would you pick?': ['这里你会选哪条街？', '여기서 고른다면 어느 길이에요?', '¿Qué calle elegirías aquí?', 'Ở đây bạn sẽ chọn con đường nào?'],
  'How does it compare with {x}?': ['和 {x} 比怎么样？', '{x}와(과) 비교하면 어때요?', '¿Cómo es comparado con {x}?', 'So với {x} thì thế nào?'],
  'Which other places feel like this?': ['还有哪些地方的感觉和这里像？', '여기와 느낌이 비슷한 곳이 또 있나요?', '¿Qué otros lugares se sienten así?', 'Còn nơi nào có cảm giác giống ở đây?'],

  // The sheet
  Message: ['发消息', '메시지', 'Mensaje', 'Nhắn tin'],
  'Message {x}': ['给 {x} 发消息', '{x}님에게 메시지', 'Mensaje para {x}', 'Nhắn cho {x}'],
  Close: ['关闭', '닫기', 'Cerrar', 'Đóng'],
  'Sign in to send this to {x}': ['登录后发给 {x}', '로그인하면 {x}님에게 보내요', 'Inicia sesión para enviárselo a {x}', 'Đăng nhập để gửi cho {x}'],
  'Use email': ['用邮箱', '이메일로 하기', 'Usar correo', 'Dùng email'],
  'What should {x} call you?': ['{x} 怎么称呼你？', '{x}님이 어떻게 부르면 될까요?', '¿Cómo quieres que te llame {x}?', '{x} nên gọi bạn là gì?'],
  Sent: ['已发送', '보냄', 'Enviado', 'Đã gửi'],
  'Get notified when {x} replies': ['{x} 回复时通知你', '{x}님이 답하면 알림 받기', 'Recibe un aviso cuando {x} responda', 'Nhận thông báo khi {x} trả lời'],
  'Turn on': ['打开', '켜기', 'Activar', 'Bật'],

  // The Messages tab (phase1148)
  // Under an agent's name when their code or link was opened and nobody has written (phase1636)
  "You're connected": ['已经接上了', '연결되었어요', 'Ya están conectados', 'Đã kết nối'],
  "You're connected. What {x} sends you comes here.": ['已经接上了。{x} 发给你的都会在这里。', '연결되었어요. {x}님이 보내는 내용이 여기에 와요.', 'Ya están conectados. Lo que {x} te envíe llega aquí.', 'Đã kết nối. Những gì {x} gửi bạn sẽ đến đây.'],
  "Notifications are off. You won't hear when {x} writes.": ['通知没有打开。{x} 发来消息时你不会知道。', '알림이 꺼져 있어요. {x}님이 메시지를 보내도 알 수 없어요.', 'Las notificaciones están desactivadas. No te enterarás cuando {x} escriba.', 'Thông báo đang tắt. Bạn sẽ không biết khi {x} nhắn.'],
  // Over the list of messages (phase1657)
  "Notifications are off. You won't hear when an agent writes.": ['通知没有打开。有 agent 发来消息时你不会知道。', '알림이 꺼져 있어요. 에이전트가 메시지를 보내도 알 수 없어요.', 'Las notificaciones están desactivadas. No te enterarás cuando un agente escriba.', 'Thông báo đang tắt. Bạn sẽ không biết khi môi giới nhắn.'],
  // An agent's own code or link, opened in the app (phase1636)
  'Connect with {x}': ['和 {x} 接上', '{x}님과 연결하기', 'Conéctate con {x}', 'Kết nối với {x}'],
  'Sign in, and what {x} sends you comes to your Messages.': ['登录后，{x} 发给你的都会到你的消息里。', '로그인하면 {x}님이 보내는 내용이 메시지로 와요.', 'Inicia sesión y lo que {x} te envíe llegará a tus Mensajes.', 'Đăng nhập để nhận những gì {x} gửi trong mục Tin nhắn.'],
  'This is your own link. Send it to a client.': ['这是你自己的链接，发给客户用的。', '본인의 링크예요. 고객에게 보내 주세요.', 'Este es tu propio enlace. Envíaselo a un cliente.', 'Đây là liên kết của chính bạn. Hãy gửi cho khách hàng.'],
  'This agent is not on Percho.': ['Percho 上没有这位 agent。', 'Percho에 없는 에이전트예요.', 'Este agente no está en Percho.', 'Môi giới này không có trên Percho.'],
  // What a shortlist's message opens with (phase1636)
  'My shortlist': ['我的选择', '내가 고른 곳', 'Mi selección', 'Danh sách của tôi'],
  'No messages yet': ['还没有消息', '아직 메시지가 없어요', 'Aún no hay mensajes', 'Chưa có tin nhắn'],
  "Ask an agent what the video doesn't show.": ['视频里没拍到的，可以问问 agent。', '영상에 안 나온 건 에이전트에게 물어보세요.', 'Pregúntale a un agente lo que el video no muestra.', 'Hãy hỏi môi giới những điều video chưa cho thấy.'],
  // Finding an agent (phase1151)
  'Agents on Percho': ['Percho 上的 agent', 'Percho의 에이전트', 'Agentes en Percho', 'Môi giới trên Percho'],
  'Find an agent': ['找 agent', '에이전트 찾기', 'Buscar un agente', 'Tìm môi giới'],
  'No agent matches "{x}".': ['没有和「{x}」相符的 agent。', '"{x}"에 맞는 에이전트가 없어요.', 'Ningún agente coincide con "{x}".', 'Không có môi giới nào khớp với "{x}".'],
  '{n} more': ['还有 {n} 个', '외 {n}곳', '{n} más', 'và {n} nơi nữa'],

  // A row pulled aside (phase1151)
  Archive: ['归档', '보관', 'Archivar', 'Lưu trữ'],
  Unarchive: ['取消归档', '보관 해제', 'Desarchivar', 'Bỏ lưu trữ'],
  Unread: ['未读', '안 읽음', 'No leído', 'Chưa đọc'],
  Read: ['已读', '읽음', 'Leído', 'Đã đọc'],
  Archived: ['已归档', '보관함', 'Archivados', 'Đã lưu trữ'],
  'Delete this conversation?': ['删除这个对话？', '이 대화를 삭제할까요?', '¿Eliminar esta conversación?', 'Xóa cuộc trò chuyện này?'],
  'It is removed from your messages. {x} still has it.': ['它会从你的消息里移除，{x} 那边仍然保留。', '내 메시지에서 사라져요. {x}님에게는 그대로 남아요.', 'Se quita de tus mensajes. {x} la conserva.', 'Cuộc trò chuyện sẽ bị gỡ khỏi tin nhắn của bạn. {x} vẫn giữ nó.'],
  'Nothing archived.': ['没有归档的对话。', '보관한 대화가 없어요.', 'Nada archivado.', 'Chưa lưu trữ gì.'],
  // Before the buyer's own last message on a row.
  'You:': ['你：', '나:', 'Tú:', 'Bạn:'],

  // What a message sends beside words (phase1172)
  Add: ['添加', '추가', 'Añadir', 'Thêm'],
  'From Saved': ['从收藏里选', '저장한 곳에서', 'De Guardados', 'Từ mục Đã lưu'],
  'Sent a home': ['发了一套房子', '매물을 보냈어요', 'Envió una casa', 'Đã gửi một căn nhà'],
  'Sent a community': ['发了一个小区', '커뮤니티를 보냈어요', 'Envió una comunidad', 'Đã gửi một khu dân cư'],
  // Photos and videos (phase1174)
  'Photos and videos': ['照片和视频', '사진과 동영상', 'Fotos y videos', 'Ảnh và video'],
  'A video can be up to a minute long.': ['视频最长一分钟。', '동영상은 최대 1분까지 보낼 수 있어요.', 'Un video puede durar hasta un minuto.', 'Video dài tối đa một phút.'],
  'That file is too large to send.': ['这个文件太大，发不了。', '파일이 너무 커서 보낼 수 없어요.', 'Ese archivo es demasiado grande para enviarlo.', 'Tệp này quá lớn để gửi.'],
  'Update the app to send photos and videos.': ['更新 app 后才能发照片和视频。', '사진과 동영상을 보내려면 앱을 업데이트하세요.', 'Actualiza la app para enviar fotos y videos.', 'Hãy cập nhật ứng dụng để gửi ảnh và video.'],
  'Sent a photo': ['发了一张照片', '사진을 보냈어요', 'Envió una foto', 'Đã gửi một ảnh'],
  'Sent {n} photos': ['发了 {n} 张照片', '사진 {n}장을 보냈어요', 'Envió {n} fotos', 'Đã gửi {n} ảnh'],
  'Sent a video': ['发了一段视频', '동영상을 보냈어요', 'Envió un video', 'Đã gửi một video'],
  'Sent {n} videos': ['发了 {n} 段视频', '동영상 {n}개를 보냈어요', 'Envió {n} videos', 'Đã gửi {n} video'],
  'Sent {n} photos and videos': ['发了 {n} 个照片和视频', '사진과 동영상 {n}개를 보냈어요', 'Envió {n} fotos y videos', 'Đã gửi {n} ảnh và video'],

  // A conversation
  Messages: ['消息', '메시지', 'Mensajes', 'Tin nhắn'],
  Open: ['打开', '열기', 'Abrir', 'Mở'],
  // Under a list an agent sent another agent, and what that one said of its places (phase1669)
  Opened: ['已打开', '열어 봄', 'Abierta', 'Đã mở'],
  Closed: ['已关闭', '닫힘', 'Cerrada', 'Đã đóng'],
  Liked: ['喜欢', '좋아요', 'Le gustó', 'Thích'],
  'Passed on': ['不考虑', '패스', 'Descartó', 'Bỏ qua'],
  Today: ['今天', '오늘', 'Hoy', 'Hôm nay'],
  Yesterday: ['昨天', '어제', 'Ayer', 'Hôm qua'],
  '{n1}:{n2} AM': ['上午 {n1}:{n2}', '오전 {n1}:{n2}', '{n1}:{n2} a. m.', '{n1}:{n2} SA'],
  '{n1}:{n2} PM': ['下午 {n1}:{n2}', '오후 {n1}:{n2}', '{n1}:{n2} p. m.', '{n1}:{n2} CH'],
  'Sign in to read your messages.': ['登录后看你的消息。', '로그인하면 메시지를 볼 수 있어요.', 'Inicia sesión para leer tus mensajes.', 'Đăng nhập để đọc tin nhắn.'],
  'This conversation is not here.': ['找不到这个对话。', '이 대화를 찾을 수 없어요.', 'Esta conversación no está aquí.', 'Không tìm thấy cuộc trò chuyện này.'],

  // Report and block
  'Report {x}?': ['举报 {x}？', '{x}님을 신고할까요?', '¿Reportar a {x}?', 'Báo cáo {x}?'],
  'Percho will read the last messages here.': ['Percho 会看这里最近的几条消息。', 'Percho가 최근 메시지를 확인해요.', 'Percho leerá los últimos mensajes de aquí.', 'Percho sẽ đọc các tin nhắn gần nhất ở đây.'],
  'Sent. Percho will look at it.': ['已提交，Percho 会处理。', '보냈어요. Percho가 확인할게요.', 'Enviado. Percho lo revisará.', 'Đã gửi. Percho sẽ xem xét.'],
  Block: ['屏蔽', '차단', 'Bloquear', 'Chặn'],
  'Block {x}': ['屏蔽 {x}', '{x}님 차단', 'Bloquear a {x}', 'Chặn {x}'],
  'Block {x}?': ['屏蔽 {x}？', '{x}님을 차단할까요?', '¿Bloquear a {x}?', 'Chặn {x}?'],
  Unblock: ['取消屏蔽', '차단 해제', 'Desbloquear', 'Bỏ chặn'],
  'Unblock {x}': ['取消屏蔽 {x}', '{x}님 차단 해제', 'Desbloquear a {x}', 'Bỏ chặn {x}'],
  'You blocked {x}.': ['你屏蔽了 {x}。', '{x}님을 차단했어요.', 'Bloqueaste a {x}.', 'Bạn đã chặn {x}.'],
  'Neither of you can send messages here until you unblock.': ['取消屏蔽之前，你们都不能在这里发消息。', '차단을 풀 때까지 서로 메시지를 보낼 수 없어요.', 'Ninguno podrá enviar mensajes aquí hasta que desbloquees.', 'Cả hai không thể nhắn ở đây cho đến khi bạn bỏ chặn.'],
  'Messages are off in this conversation.': ['这个对话不能再发消息了。', '이 대화에서는 메시지를 보낼 수 없어요.', 'Los mensajes están desactivados en esta conversación.', 'Cuộc trò chuyện này đã tắt nhắn tin.'],

  // What did not go
  "That is you. You can't message yourself.": ['这是你自己，不能给自己发消息。', '본인이에요. 자신에게는 메시지를 보낼 수 없어요.', 'Eres tú. No puedes enviarte mensajes.', 'Đây là bạn. Bạn không thể nhắn cho chính mình.'],
  'Too many messages. Try again in a minute.': ['消息发得太多了，过一分钟再试。', '메시지를 너무 많이 보냈어요. 1분 뒤에 다시 해 주세요.', 'Demasiados mensajes. Inténtalo en un minuto.', 'Quá nhiều tin nhắn. Thử lại sau một phút.'],
  "Couldn't reach Percho. Check your connection and try again.": ['连不上 Percho，请检查网络后再试。', 'Percho에 연결할 수 없어요. 연결을 확인하고 다시 해 주세요.', 'No se pudo conectar con Percho. Revisa tu conexión e inténtalo de nuevo.', 'Không kết nối được Percho. Kiểm tra mạng rồi thử lại.'],
  'Sign in again to continue.': ['请重新登录。', '다시 로그인해 주세요.', 'Vuelve a iniciar sesión para continuar.', 'Đăng nhập lại để tiếp tục.'],
  'Something went wrong. Please try again.': ['出了点问题，请再试一次。', '문제가 생겼어요. 다시 해 주세요.', 'Algo salió mal. Inténtalo de nuevo.', 'Có lỗi xảy ra. Hãy thử lại.'],
};
