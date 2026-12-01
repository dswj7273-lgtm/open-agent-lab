## 建模消息状态

~~~typescript
type ResponseState = 'pending' | 'streaming' | 'complete' | 'failed' | 'cancelled'
type Message = { id: string; text: string; state: ResponseState }
~~~

为每次请求创建 AbortController。用户切换会话或取消输出时终止当前请求。新一轮请求拥有独立 ID，过期事件无法写入新消息。

## 验收

从测试流中模拟多条增量在同一网络分片中出现，和一条跨越多个分片的情况。检查换行及多字节字符完整性，然后断开连接检查错误状态。
