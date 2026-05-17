const fs = require('fs');
const path = require('path');
const t = fs.readFileSync(path.join(__dirname, '..', 'data', 'project-store.sqlite')).toString('latin1');
let count=0,i=-1;
while((i=t.indexOf('"createdAt":"', i+1))!==-1){
    count++;
    if(count<=5){
        console.log('@',i,JSON.stringify(t.slice(Math.max(0,i-30),i+50)));
    }
}
console.log('createdAt occurrences:', count);
