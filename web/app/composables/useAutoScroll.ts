// useAutoScroll.ts
import { ref, nextTick, onMounted, onBeforeUnmount } from 'vue';

export function useAutoScroll(container: any) {
  let observer: ResizeObserver | null = null;
  // 新增：记录用户是否处于“粘性底部”状态
  const isSticky = ref(true);

  /**
   * 判断当前是否接近底部
   */
  const checkIsNearBottom = () => {
    if (!container.value) return false;
    const threshold = 150; // 阈值可根据实际情况调整
    const distance =
      container.value.scrollHeight -
      container.value.scrollTop -
      container.value.clientHeight;
    return distance < threshold;
  };

  /**
   * 滚动处理核心：滚动到底部并更新粘性状态
   */
  const scrollToBottomSafe = (force = false) => {
    nextTick(() => {
      // 如果强制滚动，先将 sticky 设为 true
      if (force) isSticky.value = true;

      requestAnimationFrame(() => {
        if (!container.value) return;

        // 只有在强制模式或当前处于粘性状态时才滚动
        if (force || isSticky.value) {
          container.value.scrollTop = container.value.scrollHeight;
        }
      });
    });
  };

  /**
   * 监听用户的滚动行为
   * 目的：用户手动往上滚时，取消粘性；用户滚到底部时，恢复粘性
   */
  const onScroll = () => {
    isSticky.value = checkIsNearBottom();
  };

  /**
   * 新消息到来时调用（通常由父组件手动触发）
   */
  const scrollToBottomIfNew = () => {
    // 新消息到来，且当前用户就在底部（或者虽不在底部但距离不远），则强制滚动
    // 如果用户正在看很久以前的历史消息，通常不打断，除非产品逻辑要求强制跳转
    if (isSticky.value) {
      scrollToBottomSafe(true);
    }
  };

  onMounted(() => {
    if (!container.value) return;

    // 1. 监听容器尺寸变化（由图片加载、窗口缩放引起）
    observer = new ResizeObserver(() => {
      // 关键修改：这里不再重新计算 isNearBottom，而是使用之前的状态
      // 如果之前就在底部，图片加载撑高容器后，应该继续吸附到底部
      if (isSticky.value) {
        scrollToBottomSafe(true);
      }
    });
    observer.observe(container.value);

    // 2. 监听滚动事件，实时更新 isSticky 状态
    container.value.addEventListener('scroll', onScroll);
  });

  onBeforeUnmount(() => {
    observer?.disconnect();
    if (container.value) {
      container.value.removeEventListener('scroll', onScroll);
    }
  });

  return {
    scrollToBottomSafe,
    scrollToBottomIfNew,
    isNearBottom: checkIsNearBottom, // 暴露原始判断方法供外部使用
  };
}
