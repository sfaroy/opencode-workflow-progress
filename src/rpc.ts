import { Rpc } from "@opencode/plugin"
import { workflowSchema } from "./workflow.js"
const sid = {type:"string",minLength:1,maxLength:256} as const
const timestamp = {anyOf:[{type:"number"},{type:"null"}]} as const
export const Progress = Rpc.define({
  id:"workflow-progress",
  methods:{snapshot:{
    input:{type:"object",properties:{sid,action:{type:"string",enum:["demo","continue","reset","refresh"]}},required:["sid"],additionalProperties:false},
    output:{type:"object",properties:{now:{type:"number"},start:timestamp,resume:timestamp,workflow:workflowSchema,idle:{type:"string",enum:["title"]}},required:["now","start","resume"],additionalProperties:false}
  }},
  events:{changed:{schema:{type:"object",properties:{sid,live:{type:"boolean"}},required:["sid"]}}}
})
