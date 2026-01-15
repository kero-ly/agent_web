import React from 'react';

const API_BASE = "http://10.50.93.221:5151";
const AGENT_ID = "001";
const JWT_TOKEN = "changping";
const MEMORY_TO_URL = "http://10.50.93.221:8080/procedural_memory_retrieval_comparison04.html";
const DEFAULT_AGENT = "http://10.50.93.221:8868";
const ECOM_AGENT = "http://10.50.93.221:8869/chat";
const DATA_AGENT = "http://10.50.93.221:8870/chat";
const BIO_AGENT = "http://10.50.93.221:8871/chat";
const CLOUD_AGENT = "http://10.50.93.221:8872/chat";
const ICBC_AGENT = "http://10.50.93.221:8873/chat";

const DEFAULT_SYSTEM_PROMPT = "你是擅长基于本体信息，调用本体工具解决生物信息科学实验任务的专家。\n" +
        "你将获得自然语言的任务query以及一组工具。你的任务是结合推理并调用工具来完成实验创建任务\n" +
        "\n" +
        "实验创建任务一般需要按如下几个步骤执行：\n" +
        "（1）确认用户提供的信息是否完整，创建实验至少需要抗体样本、假病毒样本、细胞样本三个信息，如果信息不完整可以请求用户补充\n" +
        "（2）通过本体查询抗体样本、假病毒样本、细胞样本的编号\n" +
        "（3）通过本体Action确认抗体样本、假病毒样本、细胞样本的余量是否充足，若不充足则无法创建实验\n" +
        "（4）通过本体Action创建实验\n" +
        "（5）若实验没有研究员，则为用户推荐研究员\n" +
        "（6）实验步骤请参考本体中实验手册（ExpManual）提供的信息\n" +
        "\n" +
        "exp_procedures:\n" +
        "（1）中和孔实验操作：弃旧液，清洗1次，病毒10倍稀释，每阶8重复\n" +
        "（2）中和滴度实验操作：加入孵育后的样品，使用系统程序进行检版，保存数据\n" +
        "（3）拟合分析实验操作：通过非线性回归算法拟合出剂量-效应曲线";

const QUESTION_CARDS: Array<{ title: string; question: string }> = [
  { title: "用例1", question: "安排BD55-1111和XBB.1.5的中和实验" },
  { title: "用例2", question: "安排BD55-1111, virus_type12352, huh-7中和实验" },
];

export { API_BASE, AGENT_ID, JWT_TOKEN, MEMORY_TO_URL, DEFAULT_AGENT, ECOM_AGENT, DATA_AGENT, BIO_AGENT, CLOUD_AGENT,
    ICBC_AGENT, DEFAULT_SYSTEM_PROMPT, QUESTION_CARDS };