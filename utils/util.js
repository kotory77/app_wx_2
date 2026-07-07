/**
 * ============================================================================
 * 工具函数模块 (util.js)
 * ============================================================================
 * 
 * 本模块提供全局通用的工具函数，供多个页面和功能模块使用
 * 
 * 功能模块:
 * 1. 日期时间格式化工具
 *    - formatTime: 将 Date 对象转换为易读的日期时间字符串
 *    - formatNumber: 将单个数字格式化为两位数字（补零）
 * ============================================================================
 */

/**
 * 格式化日期时间
 * 
 * @description 将 JavaScript Date 对象转换为格式化的日期时间字符串
 *              格式为: "YYYY/MM/DD HH:mm:ss"
 * 
 * @param {Date} date - JavaScript Date 对象
 * @returns {string} 格式化后的日期时间字符串，例如: "2024/12/07 14:30:45"
 * 
 * @example
 * const now = new Date();
 * const timeStr = formatTime(now);
 * console.log(timeStr); // 输出: "2024/12/07 14:30:45"
 */
const formatTime = date => {
  // 从 Date 对象中提取各个时间分量
  const year = date.getFullYear()        // 获取完整年份 (4位)
  const month = date.getMonth() + 1      // 获取月份 (0-11，需要+1 变为 1-12)
  const day = date.getDate()             // 获取日期 (1-31)
  const hour = date.getHours()           // 获取小时 (0-23)
  const minute = date.getMinutes()       // 获取分钟 (0-59)
  const second = date.getSeconds()       // 获取秒钟 (0-59)

  // 将日期部分格式化为 "YYYY/MM/DD" 格式
  // 月份和日期使用 formatNumber 补零，确保为两位数字
  const dateStr = [year, month, day].map(formatNumber).join('/')
  
  // 将时间部分格式化为 "HH:mm:ss" 格式
  // 小时、分钟和秒钟使用 formatNumber 补零，确保为两位数字
  const timeStr = [hour, minute, second].map(formatNumber).join(':')
  
  // 返回完整的日期时间字符串
  return `${dateStr} ${timeStr}`
}

/**
 * 数字补零格式化
 * 
 * @description 将一个数字转换为字符串形式，如果是一位数字则在前面补零
 *              用于日期时间格式化中的零填充
 * 
 * @param {number} n - 要格式化的数字
 * @returns {string} 格式化后的字符串
 *                   - 如果原数字 >= 10，返回原数字的字符串形式
 *                   - 如果原数字 < 10，返回前面补零的两位字符串 (例如: "05")
 * 
 * @example
 * formatNumber(5);   // 返回 "05"
 * formatNumber(12);  // 返回 "12"
 */
const formatNumber = n => {
  // 将数字转换为字符串
  n = n.toString()
  
  // 检查字符串长度是否 >= 2
  // n[1] 存在说明是两位或以上，直接返回
  // 如果只有一位数字，则在前面补零
  return n[1] ? n : `0${n}`
}

/**
 * 模块导出
 * 导出公共函数供其他模块调用
 */
module.exports = {
  formatTime  // 导出日期时间格式化函数
}
