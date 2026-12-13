import { useState } from "react";

export const EMOJI_GROUPS: { id: string; icon: string; label: string; items: string[] }[] = [
  { id: "smile", icon: "😀", label: "Smileys", items: "😀 😃 😄 😁 😆 😅 😂 🤣 🥲 ☺️ 😊 😇 🙂 🙃 😉 😌 😍 🥰 😘 😗 😙 😚 😋 😛 😝 😜 🤪 🤨 🧐 🤓 😎 🥸 🤩 🥳 😏 😒 😞 😔 😟 😕 🙁 ☹️ 😣 😖 😫 😩 🥺 😢 😭 😤 😠 😡 🤬 🤯 😳 🥵 🥶 😱 😨 😰 😥 😓 🤗 🤔 🫡 🤭 🤫 🤥 😶 😐 😑 😬 🙄 😯 😦 😧 😮 😲 🥱 😴 🤤 😪 😵 🤐 🥴 🤢 🤮 🤧 😷 🤒 🤕 🤑 🤠 😈 👻 💀 🤖 🎃".split(" ") },
  { id: "hand", icon: "👍", label: "People", items: "👍 👎 👌 🤌 ✌️ 🤞 🫰 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ ✋ 🤚 🖐️ 🖖 👋 🤝 🙏 ✍️ 💪 🦾 🙌 👏 🫶 👐 🤲 🫱 🫲 🙋 🙆 🙅 🤷 🤦 💁 🙇 🧑‍💻 👩‍💻 👨‍💻 🧑‍🎓 🧑‍💼 🧑‍🏫".split(" ") },
  { id: "heart", icon: "❤️", label: "Hearts", items: "❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💟 ♥️ 💯 ✨ 🔥 ⭐ 🌟 💫 ⚡ 💥 🎉 🎊 🎈 🎁 🏆 🥇 🏅 👑".split(" ") },
  { id: "work", icon: "💼", label: "Work", items: "💼 📁 📂 📄 📝 📌 📎 📅 🗓️ ⏰ ⏳ ✅ ❌ ❓ ❗ ⚠️ 💡 🔔 📣 📢 💬 💭 🗨️ 📞 📧 📨 🔗 🔒 🔑 🛠️ ⚙️ 💻 🖥️ ⌨️ 🖱️ 📱 📊 📈 📉 🎯 🚀 🧠 📚 🎓".split(" ") },
  { id: "food", icon: "🍕", label: "Food", items: "🍕 🍔 🍟 🌭 🥪 🌮 🌯 🥗 🍝 🍜 🍲 🍛 🍣 🍱 🥟 🍤 🍙 🍚 🍞 🥐 🥞 🧇 🍳 🧀 🍎 🍌 🍇 🍓 🍉 🍍 🥭 🥑 🍫 🍰 🎂 🍩 🍪 🍦 ☕ 🍵 🥤 🍺 🍷 🧃".split(" ") },
  { id: "nature", icon: "🌿", label: "Nature", items: "🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🦉 🦋 🐝 🐢 🐙 🐬 🐳 🌸 🌹 🌻 🌼 🌷 🌲 🌴 🍀 🍁 🌈 ☀️ 🌤️ ☁️ 🌧️ ⛈️ ❄️ 🌙 🌍".split(" ") },
  { id: "go", icon: "✈️", label: "Travel & fun", items: "🚗 🚕 🚌 🚆 ✈️ 🚀 🛵 🚲 ⛵ 🏠 🏢 🏫 🏥 🏖️ 🏔️ 🗺️ ⚽ 🏏 🏀 🎮 🎧 🎵 🎶 🎬 📷 🎨 🎤 🎸 🎲 ♟️ 🧩 🪁".split(" ") },
];
export const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

/** Small emoji palette. Click an emoji to insert it; the panel stays open so several can be added. */
export default function EmojiPicker({ onPick }: { onPick: (e: string) => void }) {
  const [g, setG] = useState(EMOJI_GROUPS[0].id);
  const group = EMOJI_GROUPS.find((x) => x.id === g) || EMOJI_GROUPS[0];
  return (
    <div className="chat-glass w-[19rem] max-w-[88vw] overflow-hidden rounded-2xl shadow-2xl" role="dialog" aria-label="Emoji picker">
      <div className="flex gap-0.5 border-b border-white/10 p-1.5" role="tablist">
        {EMOJI_GROUPS.map((x) => (
          <button key={x.id} type="button" role="tab" aria-selected={g === x.id} title={x.label} onClick={() => setG(x.id)}
            className={`flex-1 rounded-lg py-1 text-lg transition ${g === x.id ? "bg-white/15" : "opacity-60 hover:bg-white/10 hover:opacity-100"}`}>{x.icon}</button>
        ))}
      </div>
      <p className="px-3 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{group.label}</p>
      <div className="grid max-h-52 grid-cols-8 gap-0.5 overflow-y-auto p-2">
        {group.items.map((e) => (
          <button key={e} type="button" onClick={() => onPick(e)} className="rounded-lg py-1 text-xl transition hover:scale-125 hover:bg-white/10" aria-label={`Insert ${e}`}>{e}</button>
        ))}
      </div>
    </div>
  );
}
