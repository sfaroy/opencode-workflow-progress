import { Rpc } from "@opencode/plugin"
export const Lab = Rpc.define({
  id: "workflowlab",
  methods: {
    snapshot: {
      input: {type:"object", properties:{action:{type:"string",enum:["start","continue","reset","refresh"]},sid:{type:"string",minLength:1,maxLength:256}},
        required:["sid"],additionalProperties:false},
      output: {type:"object",properties:{lines:{type:"array",items:{type:"string"}}},
        required:["lines"],additionalProperties:false}
    }
  },
  events: {}
})
