## 最小模型调用

设定系统指令后将问题传入 ChatClient。把模型地址和密钥交给运行时配置，测试环境可替换模型适配器。

~~~java
ChatClient chat = builder.build();

String reply = chat.prompt()
    .system("你是 Java 学习助手，按步骤解释概念。")
    .user("解释 Spring Bean 的生命周期")
    .call()
    .content();
~~~

## 结构化输出

当调用方需要读取字段时，将结果建模为 DTO。转换成功后仍需验证必填字段、数值范围和业务枚举。失败时返回可理解的状态，并保存不含秘密的诊断信息。

~~~java
record Explanation(String concept, List<String> steps) {}

Explanation result = chat.prompt()
    .user("用三个步骤解释依赖注入")
    .call()
    .entity(Explanation.class);
~~~

## 验收标准

分别验证成功响应、空响应和格式不匹配。确保日志中仅包含请求 ID、模型名称与耗时等诊断信息。

## 参考资料

- [Spring AI ChatClient API](https://docs.spring.io/spring-ai/reference/api/chatclient.html)
