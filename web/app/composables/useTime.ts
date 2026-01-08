export const useTime = () => {
  const formatTime = (ts: string | number) => {
    if (!ts) return '';
    const d = new Date(ts);
    const now = new Date();
    const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    if (d.toDateString() === now.toDateString()) {
      return timeStr;
    }
    return `${d.toLocaleDateString([], { month: 'numeric', day: 'numeric' })} ${timeStr}`;
  };
  return { formatTime };
};
