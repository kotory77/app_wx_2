/**
 * ============================================================================
 * 灰度直方图 Worker (workers/histogram-worker.js)
 * ============================================================================
 * 
 * 在后台线程中执行像素计算, 不阻塞 UI 线程。
 * 
 * 通信协议:
 * - 接收: { pixels: ArrayBuffer, totalPixel: number }
 *   - pixels 使用 Transferable 传输, 零拷贝
 * - 返回: { histStat: ArrayBuffer, totalPixel, statSum, minGray, maxGray, peakGray, maxCount }
 *   - histStat 通过 Transferable 传回
 *
 * Worker 中无法使用 require, 所以直接内联优化算法。
 * ============================================================================
 */

worker.onMessage(function (msg) {
  try {
    const { pixels: buf, totalPixel } = msg;

    // 将 ArrayBuffer 包装为 Uint8ClampedArray
    const pixels = new Uint8ClampedArray(buf);
    const histStat = new Uint32Array(256);
    const len = pixels.length;

    // ========================================
    // 循环展开: 每次处理 4 个像素
    // ========================================
    const batchEnd = len - (len % 16);
    let i = 0;

    for (; i < batchEnd; i += 16) {
      histStat[(pixels[i]     * 77 + pixels[i + 1]  * 150 + pixels[i + 2]  * 29) >> 8]++;
      histStat[(pixels[i + 4] * 77 + pixels[i + 5]  * 150 + pixels[i + 6]  * 29) >> 8]++;
      histStat[(pixels[i + 8] * 77 + pixels[i + 9]  * 150 + pixels[i + 10] * 29) >> 8]++;
      histStat[(pixels[i + 12] * 77 + pixels[i + 13] * 150 + pixels[i + 14] * 29) >> 8]++;
    }

    for (; i < len; i += 4) {
      histStat[(pixels[i] * 77 + pixels[i + 1] * 150 + pixels[i + 2] * 29) >> 8]++;
    }

    // ========================================
    // 后处理统计
    // ========================================
    let statSum = 0, maxCount = 0, peakGray = 0;
    let minGray = 255, maxGray = 0;

    for (let g = 0; g < 256; g++) {
      const count = histStat[g];
      statSum += count;
      if (count > 0) {
        if (g < minGray) minGray = g;
        if (g > maxGray) maxGray = g;
      }
      if (count > maxCount) {
        maxCount = count;
        peakGray = g;
      }
    }

    // 将结果通过 Transferable 传回主线程
    worker.postMessage({
      histStat: histStat.buffer,
      totalPixel,
      statSum,
      minGray,
      maxGray,
      peakGray,
      maxCount
    }, [histStat.buffer]);

  } catch (err) {
    worker.postMessage({ error: err.message || String(err) });
  }
});
