import { createServer } from 'node:http'
import sirv from 'sirv'
import { attachRooms } from './rooms'

const files = sirv('dist', { etag: true })
const server = createServer((req, res) => {
  res.setHeader('Cache-Control', 'no-cache')
  files(req, res)
})
server.on('upgrade', (req, socket) => {
  if (req.url?.split('?')[0] !== '/play') socket.destroy()
})
attachRooms(server)
const port = Number(process.env.PORT || 18274)
server.listen(port, '127.0.0.1', () => console.log('Blanket Battle http://127.0.0.1:' + port))
