/**
 * ============================================================================
 * 灰度直方图优化计算模块 (utils/histogram-optimized.js)
 * ============================================================================
 * 
 * 优化策略:
 * 1. 整数运算: (R*77 + G*150 + B*29) >> 8 替代浮点 R*0.299+G*0.587+B*0.114
 *    - 77/256=0.3008, 150/256=0.5859, 29/256=0.1133
 *    - 误差 < 0.002, 范围严格 0-255, 无需边界检查
 * 2. 8路循环展开: 每次迭代处理 8 个像素 (32 字节)，最大化减少循环开销
 * 3. 移除热循环分支: minGray/maxGray 在后处理中计算
 * 4. TypedArray: 全程使用 Uint32Array
 *
 * @param {Uint8ClampedArray} pixels - 从 Canvas getImageData 获取的像素数据
 * @param {number} totalPixel - 图片总像素数 (w*h)
 * @returns {Object} 直方图计算结果
 */

function computeHistogram(pixels, totalPixel) {
  // 创建 256 长度的直方图数组
  const histStat = new Uint32Array(256);
  const len = pixels.length;

  // ========================================
  // 8路循环展开: 每次处理 8 个像素 (32 字节)
  // ========================================
  const batchEnd = len - (len % 32);
  let i = 0;

  for (; i < batchEnd; i += 32) {
    histStat[(pixels[i]      * 77 + pixels[i + 1]  * 150 + pixels[i + 2]  * 29) >> 8]++;
    histStat[(pixels[i + 4]  * 77 + pixels[i + 5]  * 150 + pixels[i + 6]  * 29) >> 8]++;
    histStat[(pixels[i + 8]  * 77 + pixels[i + 9]  * 150 + pixels[i + 10] * 29) >> 8]++;
    histStat[(pixels[i + 12] * 77 + pixels[i + 13] * 150 + pixels[i + 14] * 29) >> 8]++;
    histStat[(pixels[i + 16] * 77 + pixels[i + 17] * 150 + pixels[i + 18] * 29) >> 8]++;
    histStat[(pixels[i + 20] * 77 + pixels[i + 21] * 150 + pixels[i + 22] * 29) >> 8]++;
    histStat[(pixels[i + 24] * 77 + pixels[i + 25] * 150 + pixels[i + 26] * 29) >> 8]++;
    histStat[(pixels[i + 28] * 77 + pixels[i + 29] * 150 + pixels[i + 30] * 29) >> 8]++;
  }

  // ========================================
  // 处理剩余像素 (不足 8 个的部分)
  // ========================================
  for (; i < len; i += 4) {
    histStat[(pixels[i] * 77 + pixels[i + 1] * 150 + pixels[i + 2] * 29) >> 8]++;
  }

  // ========================================
  // 后处理: 计算统计量 (minGray, maxGray, peakGray, maxCount, statSum)
  // 用一次 256 次迭代的轻量扫描代替热循环中的分支
  // ========================================
  let statSum = 0;
  let maxCount = 0;
  let peakGray = 0;
  let minGray = 255;
  let maxGray = 0;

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

  return {
    histStat,
    totalPixel,
    statSum,
    minGray,
    maxGray,
    peakGray,
    maxCount
  };
}

module.exports = { computeHistogram };
